package com.taeoh.api.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.taeoh.api.entity.MerchItem;
import com.taeoh.api.entity.SiteSetting;
import com.taeoh.api.entity.Song;
import com.taeoh.api.repository.MerchItemRepository;
import com.taeoh.api.repository.SiteSettingRepository;
import com.taeoh.api.repository.SongRepository;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Thread-safe in-memory read-through cache for public catalog & site settings.
 * Eliminates repetitive cross-network PostgreSQL queries on public page loads while
 * guaranteeing immediate consistency via explicit invalidation on every admin write.
 */
@Service
public class CatalogCacheService {

    public static final String UPCOMING_EVENTS_KEY = "upcomingEventsJson";
    public static final String NEAREST_UPCOMING_EVENT_ID_KEY = "nearestUpcomingEventId";
    private static final ZoneId EVENT_ZONE = ZoneId.of("Asia/Bangkok");
    private static final long CACHE_TTL_MS = 5 * 60 * 1000L; // 5 minutes soft refresh

    private record TimedSnapshot<T>(T value, long expiresAtMs) {
        boolean isFresh(long nowMs) {
            return nowMs < expiresAtMs;
        }
    }

    private final SongRepository songRepository;
    private final MerchItemRepository merchItemRepository;
    private final SiteSettingRepository siteSettingRepository;
    private final ObjectMapper objectMapper;

    private volatile TimedSnapshot<List<Song>> songsCache;
    private volatile TimedSnapshot<List<MerchItem>> merchCache;
    private volatile TimedSnapshot<Map<String, String>> siteSettingsCache;

    public CatalogCacheService(
            SongRepository songRepository,
            MerchItemRepository merchItemRepository,
            SiteSettingRepository siteSettingRepository,
            ObjectMapper objectMapper
    ) {
        this.songRepository = songRepository;
        this.merchItemRepository = merchItemRepository;
        this.siteSettingRepository = siteSettingRepository;
        this.objectMapper = objectMapper;
    }

    public List<Song> getSongs() {
        long now = System.currentTimeMillis();
        TimedSnapshot<List<Song>> snap = this.songsCache;
        if (snap != null && snap.isFresh(now)) {
            return snap.value();
        }
        synchronized (this) {
            snap = this.songsCache;
            if (snap != null && snap.isFresh(now)) {
                return snap.value();
            }
            List<Song> fresh = List.copyOf(songRepository.findAllByOrderByDisplayOrderAscIdAsc());
            this.songsCache = new TimedSnapshot<>(fresh, now + CACHE_TTL_MS);
            return fresh;
        }
    }

    public List<MerchItem> getMerch() {
        long now = System.currentTimeMillis();
        TimedSnapshot<List<MerchItem>> snap = this.merchCache;
        if (snap != null && snap.isFresh(now)) {
            return snap.value();
        }
        synchronized (this) {
            snap = this.merchCache;
            if (snap != null && snap.isFresh(now)) {
                return snap.value();
            }
            List<MerchItem> fresh = List.copyOf(merchItemRepository.findAllByOrderByDisplayOrderAscIdAsc());
            this.merchCache = new TimedSnapshot<>(fresh, now + CACHE_TTL_MS);
            return fresh;
        }
    }

    public Map<String, String> getRawSiteSettings() {
        long now = System.currentTimeMillis();
        TimedSnapshot<Map<String, String>> snap = this.siteSettingsCache;
        if (snap != null && snap.isFresh(now)) {
            return snap.value();
        }
        synchronized (this) {
            snap = this.siteSettingsCache;
            if (snap != null && snap.isFresh(now)) {
                return snap.value();
            }
            Map<String, String> map = new LinkedHashMap<>();
            for (SiteSetting setting : siteSettingRepository.findAll()) {
                map.put(setting.getKey(), setting.getValue());
            }
            Map<String, String> fresh = Collections.unmodifiableMap(map);
            this.siteSettingsCache = new TimedSnapshot<>(fresh, now + CACHE_TTL_MS);
            return fresh;
        }
    }

    /**
     * Returns site settings enriched with the real-time nearest upcoming event ID.
     */
    public Map<String, String> getSiteCopyWithComputed() {
        Map<String, String> copy = new LinkedHashMap<>(getRawSiteSettings());
        String nearestId = resolveNearestUpcomingEventId(copy.get(UPCOMING_EVENTS_KEY));
        if (nearestId != null) {
            copy.put(NEAREST_UPCOMING_EVENT_ID_KEY, nearestId);
        }
        return copy;
    }

    public void invalidateSongs() {
        this.songsCache = null;
    }

    public void invalidateMerch() {
        this.merchCache = null;
    }

    public void invalidateSiteSettings() {
        this.siteSettingsCache = null;
    }

    public String resolveNearestUpcomingEventId(String upcomingEventsJson) {
        if (upcomingEventsJson == null || upcomingEventsJson.isBlank()) {
            return null;
        }
        try {
            JsonNode root = objectMapper.readTree(upcomingEventsJson);
            if (!root.isArray()) {
                return null;
            }
            Instant now = Instant.now();
            String nearestId = null;
            Instant nearestInstant = null;

            for (JsonNode node : root) {
                String id = node.path("id").asText("").trim();
                String eventDate = node.path("eventDate").asText("").trim();
                if (id.isEmpty() || eventDate.isEmpty()) {
                    continue;
                }
                Instant eventInstant = parseEventInstant(eventDate);
                if (eventInstant == null || !eventInstant.isAfter(now)) {
                    continue;
                }
                if (nearestInstant == null || eventInstant.isBefore(nearestInstant)) {
                    nearestInstant = eventInstant;
                    nearestId = id;
                }
            }
            return nearestId;
        } catch (Exception ignored) {
            return null;
        }
    }

    private Instant parseEventInstant(String raw) {
        try {
            if (raw.endsWith("Z") || raw.matches(".*[+-]\\d{2}:?\\d{2}$")) {
                return OffsetDateTime.parse(raw).toInstant();
            }
            String normalized = raw.replace(' ', 'T');
            LocalDateTime ldt = LocalDateTime.parse(normalized, DateTimeFormatter.ISO_LOCAL_DATE_TIME);
            return ldt.atZone(EVENT_ZONE).toInstant();
        } catch (Exception ignored) {
            return null;
        }
    }
}
