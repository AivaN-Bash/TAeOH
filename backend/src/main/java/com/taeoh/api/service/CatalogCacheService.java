package com.taeoh.api.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.taeoh.api.entity.MerchItem;
import com.taeoh.api.entity.SiteSetting;
import com.taeoh.api.entity.Song;
import com.taeoh.api.entity.UpcomingEventItem;
import com.taeoh.api.repository.MerchItemRepository;
import com.taeoh.api.repository.SiteSettingRepository;
import com.taeoh.api.repository.SongRepository;
import com.taeoh.api.repository.UpcomingEventRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.lang.ref.SoftReference;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Memory-adaptive read-through cache with automatic Plan-B Direct-DB fallback:
 * 1. Entries are wrapped in {@link SoftReference} so the JVM GC automatically reclaims them
 *    before OutOfMemoryError can ever occur.
 * 2. Enforces a per-section byte budget (~2.5 MB) AND a live JVM heap headroom circuit breaker
 *    (requires >= 48 MB / 22% free headroom). If the catalog grows large with base64 images or
 *    heap pressure rises, Plan B activates automatically: RAM cache is bypassed/evicted and reads
 *    stream directly from PostgreSQL without crashing or losing data.
 */
@Service
public class CatalogCacheService {

    public static final String UPCOMING_EVENTS_KEY = "upcomingEventsJson";
    public static final String NEAREST_UPCOMING_EVENT_ID_KEY = "nearestUpcomingEventId";

    private static final ZoneId EVENT_ZONE = ZoneId.of("Asia/Bangkok");
    private static final long CACHE_TTL_MS = 5 * 60 * 1000L; // 5 minutes soft refresh
    private static final long MAX_SECTION_CACHE_BYTES = 10_000_000L; // ~10 MB cap per section (SoftReference + 48MB heap guard)
    private static final long MIN_FREE_HEAP_BYTES = 48L * 1024L * 1024L; // 48 MB minimum headroom
    private static final double MIN_FREE_HEAP_RATIO = 0.22; // 22% minimum free heap ratio

    private record TimedSnapshot<T>(T value, long expiresAtMs) {
        boolean isFresh(long nowMs) {
            return nowMs < expiresAtMs;
        }
    }

    private final SongRepository songRepository;
    private final MerchItemRepository merchItemRepository;
    private final UpcomingEventRepository upcomingEventRepository;
    private final SiteSettingRepository siteSettingRepository;
    private final ObjectMapper objectMapper;

    private final AtomicLong revision = new AtomicLong(1);

    private volatile SoftReference<TimedSnapshot<List<Song>>> songsRef = new SoftReference<>(null);
    private volatile SoftReference<TimedSnapshot<List<MerchItem>>> merchRef = new SoftReference<>(null);
    private volatile SoftReference<TimedSnapshot<List<UpcomingEventItem>>> upcomingRef = new SoftReference<>(null);
    private volatile SoftReference<TimedSnapshot<Map<String, String>>> siteSettingsRef = new SoftReference<>(null);

    public CatalogCacheService(
            SongRepository songRepository,
            MerchItemRepository merchItemRepository,
            UpcomingEventRepository upcomingEventRepository,
            SiteSettingRepository siteSettingRepository,
            ObjectMapper objectMapper
    ) {
        this.songRepository = songRepository;
        this.merchItemRepository = merchItemRepository;
        this.upcomingEventRepository = upcomingEventRepository;
        this.siteSettingRepository = siteSettingRepository;
        this.objectMapper = objectMapper;
    }

    public long getRevision() {
        return revision.get();
    }

    /**
     * Live JVM heap circuit breaker: returns true when free heap headroom is tight,
     * triggering Plan-B direct PostgreSQL reads instead of holding snapshots in RAM.
     */
    public boolean isHeapUnderPressure() {
        Runtime rt = Runtime.getRuntime();
        long max = rt.maxMemory();
        if (max <= 0 || max == Long.MAX_VALUE) {
            return false;
        }
        long used = rt.totalMemory() - rt.freeMemory();
        long available = max - used;
        return available < MIN_FREE_HEAP_BYTES || ((double) available / (double) max) < MIN_FREE_HEAP_RATIO;
    }

    public void evictAll() {
        songsRef = new SoftReference<>(null);
        merchRef = new SoftReference<>(null);
        upcomingRef = new SoftReference<>(null);
        siteSettingsRef = new SoftReference<>(null);
    }

    @Transactional(readOnly = true)
    public List<Song> getSongs() {
        if (isHeapUnderPressure()) {
            evictAll();
            return songRepository.findAllByOrderByDisplayOrderAscIdAsc();
        }
        long now = System.currentTimeMillis();
        TimedSnapshot<List<Song>> snap = songsRef.get();
        if (snap != null && snap.isFresh(now)) {
            return snap.value();
        }
        synchronized (this) {
            snap = songsRef.get();
            if (snap != null && snap.isFresh(now)) {
                return snap.value();
            }
            List<Song> fresh = List.copyOf(songRepository.findAllByOrderByDisplayOrderAscIdAsc());
            if (!isHeapUnderPressure() && estimateSongsBytes(fresh) <= MAX_SECTION_CACHE_BYTES) {
                songsRef = new SoftReference<>(new TimedSnapshot<>(fresh, now + CACHE_TTL_MS));
            } else {
                songsRef = new SoftReference<>(null);
            }
            return fresh;
        }
    }

    @Transactional(readOnly = true)
    public List<MerchItem> getMerch() {
        if (isHeapUnderPressure()) {
            evictAll();
            return merchItemRepository.findAllByOrderByDisplayOrderAscIdAsc();
        }
        long now = System.currentTimeMillis();
        TimedSnapshot<List<MerchItem>> snap = merchRef.get();
        if (snap != null && snap.isFresh(now)) {
            return snap.value();
        }
        synchronized (this) {
            snap = merchRef.get();
            if (snap != null && snap.isFresh(now)) {
                return snap.value();
            }
            List<MerchItem> fresh = List.copyOf(merchItemRepository.findAllByOrderByDisplayOrderAscIdAsc());
            if (!isHeapUnderPressure() && estimateMerchBytes(fresh) <= MAX_SECTION_CACHE_BYTES) {
                merchRef = new SoftReference<>(new TimedSnapshot<>(fresh, now + CACHE_TTL_MS));
            } else {
                merchRef = new SoftReference<>(null);
            }
            return fresh;
        }
    }

    @Transactional(readOnly = true)
    public Map<String, String> getRawSiteSettings() {
        if (isHeapUnderPressure()) {
            evictAll();
            return loadSiteSettingsFromDb();
        }
        long now = System.currentTimeMillis();
        TimedSnapshot<Map<String, String>> snap = siteSettingsRef.get();
        if (snap != null && snap.isFresh(now)) {
            return snap.value();
        }
        synchronized (this) {
            snap = siteSettingsRef.get();
            if (snap != null && snap.isFresh(now)) {
                return snap.value();
            }
            Map<String, String> fresh = Collections.unmodifiableMap(loadSiteSettingsFromDb());
            if (!isHeapUnderPressure() && estimateMapBytes(fresh) <= MAX_SECTION_CACHE_BYTES) {
                siteSettingsRef = new SoftReference<>(new TimedSnapshot<>(fresh, now + CACHE_TTL_MS));
            } else {
                siteSettingsRef = new SoftReference<>(null);
            }
            return fresh;
        }
    }

    private Map<String, String> loadSiteSettingsFromDb() {
        Map<String, String> map = new LinkedHashMap<>();
        for (SiteSetting setting : siteSettingRepository.findAll()) {
            map.put(setting.getKey(), setting.getValue());
        }
        return map;
    }

    @Transactional(readOnly = true)
    public List<UpcomingEventItem> getUpcomingEvents() {
        List<UpcomingEventItem> cachedOrFresh;
        if (isHeapUnderPressure()) {
            evictAll();
            cachedOrFresh = upcomingEventRepository.findAllByOrderByEventDateAscIdAsc();
        } else {
            long now = System.currentTimeMillis();
            TimedSnapshot<List<UpcomingEventItem>> snap = upcomingRef.get();
            if (snap != null && snap.isFresh(now)) {
                cachedOrFresh = snap.value();
            } else {
                synchronized (this) {
                    snap = upcomingRef.get();
                    if (snap != null && snap.isFresh(now)) {
                        cachedOrFresh = snap.value();
                    } else {
                        List<UpcomingEventItem> fresh = List.copyOf(upcomingEventRepository.findAllByOrderByEventDateAscIdAsc());
                        if (!isHeapUnderPressure() && estimateUpcomingBytes(fresh) <= MAX_SECTION_CACHE_BYTES) {
                            upcomingRef = new SoftReference<>(new TimedSnapshot<>(fresh, now + CACHE_TTL_MS));
                        } else {
                            upcomingRef = new SoftReference<>(null);
                        }
                        cachedOrFresh = fresh;
                    }
                }
            }
        }
        return filterAndPurgeExpiredUpcomingEvents(cachedOrFresh);
    }

    /**
     * Guarantees ended events are never served to visitors and asynchronously purges
     * expired rows from PostgreSQL so past events are automatically taken down and gone.
     */
    private List<UpcomingEventItem> filterAndPurgeExpiredUpcomingEvents(List<UpcomingEventItem> items) {
        if (items == null || items.isEmpty()) return List.of();
        Instant now = Instant.now();
        List<UpcomingEventItem> active = new java.util.ArrayList<>(items.size());
        List<Long> expiredIds = new java.util.ArrayList<>();
        for (UpcomingEventItem item : items) {
            Instant inst = item.getEventDate() != null ? parseEventInstant(item.getEventDate().trim()) : null;
            if (inst != null && !inst.isAfter(now)) {
                if (item.getId() != null) {
                    expiredIds.add(item.getId());
                }
            } else {
                active.add(item);
            }
        }
        if (!expiredIds.isEmpty()) {
            upcomingRef = new SoftReference<>(null);
            revision.incrementAndGet();
            List<Long> toDelete = List.copyOf(expiredIds);
            Thread.ofVirtual().name("purge-expired-events").start(() -> {
                try {
                    upcomingEventRepository.deleteAllByIdInBatch(toDelete);
                } catch (Exception ignored) {
                    // Safe fallback if already deleted by another request
                }
            });
        }
        return List.copyOf(active);
    }

    /**
     * Returns site settings enriched with the real-time nearest upcoming event ID.
     */
    @Transactional(readOnly = true)
    public Map<String, String> getSiteCopyWithComputed() {
        Map<String, String> copy = new LinkedHashMap<>(getRawSiteSettings());
        String nearestId = resolveNearestFromTable(getUpcomingEvents());
        if (nearestId == null) {
            nearestId = resolveNearestUpcomingEventId(copy.get(UPCOMING_EVENTS_KEY));
        }
        if (nearestId != null) {
            copy.put(NEAREST_UPCOMING_EVENT_ID_KEY, nearestId);
        }
        return copy;
    }

    private String resolveNearestFromTable(List<UpcomingEventItem> items) {
        if (items == null || items.isEmpty()) return null;
        Instant now = Instant.now();
        String nearestId = null;
        Instant nearestInstant = null;
        for (UpcomingEventItem item : items) {
            if (item.getId() == null || item.getEventDate() == null || item.getEventDate().isBlank()) {
                continue;
            }
            Instant inst = parseEventInstant(item.getEventDate().trim());
            if (inst == null || !inst.isAfter(now)) {
                continue;
            }
            if (nearestInstant == null || inst.isBefore(nearestInstant)) {
                nearestInstant = inst;
                nearestId = String.valueOf(item.getId());
            }
        }
        return nearestId;
    }

    public void invalidateSongs() {
        songsRef = new SoftReference<>(null);
        revision.incrementAndGet();
    }

    public void invalidateMerch() {
        merchRef = new SoftReference<>(null);
        revision.incrementAndGet();
    }

    public void invalidateUpcomingEvents() {
        upcomingRef = new SoftReference<>(null);
        revision.incrementAndGet();
    }

    public void invalidateSiteSettings() {
        siteSettingsRef = new SoftReference<>(null);
        revision.incrementAndGet();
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

    private static long estimateSongsBytes(List<Song> songs) {
        long total = 64;
        for (Song s : songs) {
            total += 160;
            total += strBytes(s.getTitle()) + strBytes(s.getArtist()) + strBytes(s.getCoverUrl());
        }
        return total;
    }

    private static long estimateMerchBytes(List<MerchItem> merch) {
        long total = 64;
        for (MerchItem m : merch) {
            total += 180;
            total += strBytes(m.getName()) + strBytes(m.getDescription()) + strBytes(m.getImageUrl());
        }
        return total;
    }

    private static long estimateUpcomingBytes(List<UpcomingEventItem> items) {
        long total = 64;
        for (UpcomingEventItem e : items) {
            total += 180;
            total += strBytes(e.getTitle()) + strBytes(e.getSubtitle()) + strBytes(e.getImageUrl());
        }
        return total;
    }

    private static long estimateMapBytes(Map<String, String> map) {
        long total = 64;
        for (Map.Entry<String, String> e : map.entrySet()) {
            total += 48 + strBytes(e.getKey()) + strBytes(e.getValue());
        }
        return total;
    }

    private static long strBytes(String s) {
        // Java 21 Compact Strings store Latin-1 / Base64 ASCII at 1 byte per char (+ object header)
        return s == null ? 0 : 24L + (long) s.length();
    }
}
