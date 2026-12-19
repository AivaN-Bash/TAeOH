package com.taeoh.api.controller;

import com.taeoh.api.entity.MerchItem;
import com.taeoh.api.entity.Song;
import com.taeoh.api.entity.UpcomingEventItem;
import com.taeoh.api.service.CatalogCacheService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * Single round-trip public bootstrap endpoint returning songs, merch, upcoming events, and site settings together.
 * Supports weak ETag (304 Not Modified with zero JSON allocation) and CDN stale-while-revalidate.
 */
@RestController
public class BootstrapController {

    private static final String EDGE_CACHE_HEADER =
            "public, max-age=0, s-maxage=1, stale-while-revalidate=604800, stale-if-error=604800";

    public record BootstrapResponse(
            List<Song> songs,
            List<MerchItem> merch,
            List<UpcomingEventItem> upcomingEvents,
            Map<String, String> siteCopy,
            long generatedAt
    ) {}

    private final CatalogCacheService catalogCacheService;

    public BootstrapController(CatalogCacheService catalogCacheService) {
        this.catalogCacheService = catalogCacheService;
    }

    @GetMapping("/api/bootstrap")
    public ResponseEntity<BootstrapResponse> getBootstrap(
            @RequestHeader(value = "If-None-Match", required = false) String ifNoneMatch
    ) {
        List<UpcomingEventItem> upcomingEvents = catalogCacheService.getUpcomingEvents();
        Map<String, String> siteCopy = catalogCacheService.getSiteCopyWithComputed();
        if (!upcomingEvents.isEmpty() || "true".equals(siteCopy.get("upcomingEventsTableSeeded"))) {
            siteCopy.remove(CatalogCacheService.UPCOMING_EVENTS_KEY);
        }
        String nearestId = siteCopy.getOrDefault(CatalogCacheService.NEAREST_UPCOMING_EVENT_ID_KEY, "none");
        String token = "r" + catalogCacheService.getRevision() + "-" + nearestId;
        String etag = "W/\"" + token + "\"";

        if (ifNoneMatch != null && ifNoneMatch.contains("\"" + token + "\"")) {
            return ResponseEntity.status(HttpStatus.NOT_MODIFIED)
                    .header("Cache-Control", EDGE_CACHE_HEADER)
                    .header("ETag", etag)
                    .build();
        }

        BootstrapResponse payload = new BootstrapResponse(
                catalogCacheService.getSongs(),
                catalogCacheService.getMerch(),
                upcomingEvents,
                siteCopy,
                System.currentTimeMillis()
        );
        return ResponseEntity.ok()
                .header("Cache-Control", EDGE_CACHE_HEADER)
                .header("ETag", etag)
                .body(payload);
    }
}
