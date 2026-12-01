package com.taeoh.api.controller;

import com.taeoh.api.entity.MerchItem;
import com.taeoh.api.entity.Song;
import com.taeoh.api.service.CatalogCacheService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * Single round-trip public bootstrap endpoint returning songs, merch, and site settings together.
 * Includes CDN stale-while-revalidate headers so Vercel Edge can serve the last admin-saved
 * snapshot instantly even while the Render container is asleep or cold-starting.
 */
@RestController
public class BootstrapController {

    private static final String EDGE_CACHE_HEADER =
            "public, max-age=0, s-maxage=15, stale-while-revalidate=604800, stale-if-error=604800";

    public record BootstrapResponse(
            List<Song> songs,
            List<MerchItem> merch,
            Map<String, String> siteCopy,
            long generatedAt
    ) {}

    private final CatalogCacheService catalogCacheService;

    public BootstrapController(CatalogCacheService catalogCacheService) {
        this.catalogCacheService = catalogCacheService;
    }

    @GetMapping("/api/bootstrap")
    public ResponseEntity<BootstrapResponse> getBootstrap() {
        BootstrapResponse payload = new BootstrapResponse(
                catalogCacheService.getSongs(),
                catalogCacheService.getMerch(),
                catalogCacheService.getSiteCopyWithComputed(),
                System.currentTimeMillis()
        );
        return ResponseEntity.ok()
                .header("Cache-Control", EDGE_CACHE_HEADER)
                .body(payload);
    }
}
