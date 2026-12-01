package com.taeoh.api.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Memory-safe, admin-only YouTube metadata resolver:
 * - Uses Java 21 virtual threads on HttpClient (zero idle OS worker thread stack overhead).
 * - Strictly caps HTTP response reads (64 KB for Data API JSON; early-exit 256 KB stream cap for fallback).
 * - Distinguishes "video private/not found" (no wasted fallback scrape) from "API unavailable".
 * - Caches up to 64 recent lookups (~20 KB total) for 1 hour to save API quota and latency.
 */
@RestController
public class YouTubeMetaController {

    private static final Pattern VIDEO_ID_PATTERN = Pattern.compile("^[a-zA-Z0-9_-]{6,32}$");
    private static final Pattern LENGTH_SECONDS_PATTERN = Pattern.compile("\"lengthSeconds\"\\s*:\\s*\"(\\d+)\"");
    private static final Pattern PUBLISH_DATE_PATTERN = Pattern.compile("\"(?:publishDate|uploadDate)\"\\s*:\\s*\"(\\d{4}-\\d{2}-\\d{2})");
    private static final Pattern ISO_DATE_PREFIX_PATTERN = Pattern.compile("^(\\d{4}-\\d{2}-\\d{2})");

    private static final int MAX_API_JSON_BYTES = 64 * 1024;      // 64 KB max for Data API v3 / oEmbed JSON
    private static final int MAX_WATCH_SCAN_BYTES = 256 * 1024;   // 256 KB max stream scan for fallback
    private static final int MAX_CACHE_ENTRIES = 64;              // ~20 KB max RAM footprint
    private static final long CACHE_TTL_MS = 60 * 60 * 1000L;     // 1 hour

    public record YouTubeMetaResponse(
            String youtubeId,
            String title,
            String channelTitle,
            String duration,
            Integer releaseYear,
            String releaseDate,
            String thumbnailUrl,
            String source
    ) {}

    private record WatchScanMeta(String duration, String releaseDate) {}

    private record CachedMeta(YouTubeMetaResponse response, long expiresAtMs) {}

    private enum ApiStatus { FOUND, NOT_FOUND, UNAVAILABLE }

    private record ApiResult(ApiStatus status, YouTubeMetaResponse response) {}

    private final ObjectMapper objectMapper;
    private final String youtubeApiKey;
    private final HttpClient httpClient;
    private final Map<String, CachedMeta> metaCache = Collections.synchronizedMap(
            new LinkedHashMap<>(32, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, CachedMeta> eldest) {
                    return size() > MAX_CACHE_ENTRIES;
                }
            }
    );

    public YouTubeMetaController(
            ObjectMapper objectMapper,
            @Value("${app.youtube.api-key:}") String youtubeApiKey
    ) {
        this.objectMapper = objectMapper;
        this.youtubeApiKey = youtubeApiKey != null ? youtubeApiKey.trim() : "";
        this.httpClient = HttpClient.newBuilder()
                .executor(Executors.newVirtualThreadPerTaskExecutor())
                .connectTimeout(Duration.ofSeconds(5))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    @GetMapping("/api/admin/youtube-meta")
    public YouTubeMetaResponse getYouTubeMeta(@RequestParam("id") String rawId) {
        String videoId = rawId != null ? rawId.trim() : "";
        if (!VIDEO_ID_PATTERN.matcher(videoId).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid YouTube video ID");
        }

        long now = System.currentTimeMillis();
        CachedMeta cached = metaCache.get(videoId);
        if (cached != null && now < cached.expiresAtMs()) {
            return cached.response();
        }

        if (!youtubeApiKey.isEmpty()) {
            ApiResult apiResult = fetchFromDataApi(videoId);
            if (apiResult.status() == ApiStatus.FOUND && apiResult.response() != null) {
                metaCache.put(videoId, new CachedMeta(apiResult.response(), now + CACHE_TTL_MS));
                return apiResult.response();
            }
            if (apiResult.status() == ApiStatus.NOT_FOUND) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "YouTube video not found or is private");
            }
        }

        YouTubeMetaResponse fromFallback = fetchFromPublicFallback(videoId);
        if (fromFallback != null) {
            metaCache.put(videoId, new CachedMeta(fromFallback, now + CACHE_TTL_MS));
            return fromFallback;
        }

        throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Could not fetch YouTube metadata for this video");
    }

    private ApiResult fetchFromDataApi(String videoId) {
        try {
            String url = "https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id="
                    + URLEncoder.encode(videoId, StandardCharsets.UTF_8)
                    + "&key=" + URLEncoder.encode(youtubeApiKey, StandardCharsets.UTF_8);

            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(6))
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<InputStream> res = httpClient.send(req, HttpResponse.BodyHandlers.ofInputStream());
            try (InputStream in = res.body()) {
                if (res.statusCode() != 200) {
                    return new ApiResult(ApiStatus.UNAVAILABLE, null);
                }
                String json = readUpToBytes(in, MAX_API_JSON_BYTES);
                JsonNode root = objectMapper.readTree(json);
                JsonNode items = root.path("items");
                if (!items.isArray() || items.isEmpty()) {
                    return new ApiResult(ApiStatus.NOT_FOUND, null);
                }

                JsonNode item = items.get(0);
                JsonNode snippet = item.path("snippet");
                JsonNode details = item.path("contentDetails");

                String title = snippet.path("title").asText("").trim();
                String channel = snippet.path("channelTitle").asText("").trim();
                String liveState = snippet.path("liveBroadcastContent").asText("none");
                String isoDuration = details.path("duration").asText("").trim();
                String formattedDuration = formatIsoDuration(isoDuration);
                if (formattedDuration.isEmpty() && "live".equalsIgnoreCase(liveState)) {
                    formattedDuration = "LIVE";
                }
                String publishedAt = snippet.path("publishedAt").asText("");
                Integer year = parseYear(publishedAt);
                String releaseDate = parseIsoDate(publishedAt);
                String thumb = pickBestThumbnail(snippet.path("thumbnails"), videoId);

                return new ApiResult(
                        ApiStatus.FOUND,
                        new YouTubeMetaResponse(videoId, title, channel, formattedDuration, year, releaseDate, thumb, "youtube-api-v3")
                );
            }
        } catch (Exception ignored) {
            return new ApiResult(ApiStatus.UNAVAILABLE, null);
        }
    }

    private YouTubeMetaResponse fetchFromPublicFallback(String videoId) {
        String title = "";
        String channel = "";
        String thumb = "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg";
        String duration = "";
        String releaseDate = "";

        try {
            String oembedUrl = "https://www.youtube.com/oembed?url="
                    + URLEncoder.encode("https://www.youtube.com/watch?v=" + videoId, StandardCharsets.UTF_8)
                    + "&format=json";
            HttpRequest oembedReq = HttpRequest.newBuilder(URI.create(oembedUrl))
                    .timeout(Duration.ofSeconds(5))
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            HttpResponse<InputStream> oembedRes = httpClient.send(oembedReq, HttpResponse.BodyHandlers.ofInputStream());
            try (InputStream in = oembedRes.body()) {
                if (oembedRes.statusCode() == 200) {
                    JsonNode node = objectMapper.readTree(readUpToBytes(in, MAX_API_JSON_BYTES));
                    title = node.path("title").asText("").trim();
                    channel = node.path("author_name").asText("").trim();
                    String oembedThumb = node.path("thumbnail_url").asText("").trim();
                    if (!oembedThumb.isEmpty()) {
                        thumb = oembedThumb;
                    }
                } else if (oembedRes.statusCode() == 404 || oembedRes.statusCode() == 401) {
                    return null;
                }
            }
        } catch (Exception ignored) {
            // Continue to bounded watch-page scan
        }

        try {
            HttpRequest pageReq = HttpRequest.newBuilder(URI.create("https://www.youtube.com/watch?v=" + videoId))
                    .timeout(Duration.ofSeconds(6))
                    .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
                    .header("Accept-Language", "en-US,en;q=0.9")
                    .GET()
                    .build();
            HttpResponse<InputStream> pageRes = httpClient.send(pageReq, HttpResponse.BodyHandlers.ofInputStream());
            try (InputStream in = pageRes.body()) {
                if (pageRes.statusCode() == 200) {
                    WatchScanMeta meta = scanStreamForWatchMeta(in, MAX_WATCH_SCAN_BYTES);
                    duration = meta.duration();
                    releaseDate = meta.releaseDate();
                }
            }
        } catch (Exception ignored) {
            // Duration & publishDate stay empty if watch page is rate-limited
        }

        if (title.isEmpty() && duration.isEmpty()) {
            return null;
        }
        Integer year = parseYear(releaseDate);
        return new YouTubeMetaResponse(videoId, title, channel, duration, year, releaseDate, thumb, "public-fallback");
    }

    private static String readUpToBytes(InputStream in, int maxBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream(Math.min(maxBytes, 4096));
        byte[] buf = new byte[4096];
        int remaining = maxBytes;
        int n;
        while (remaining > 0 && (n = in.read(buf, 0, Math.min(buf.length, remaining))) != -1) {
            out.write(buf, 0, n);
            remaining -= n;
        }
        return out.toString(StandardCharsets.UTF_8);
    }

    /**
     * Streams up to maxBytes in 8 KB chunks and aborts early once both lengthSeconds and publishDate/uploadDate
     * are found, avoiding buffering multi-megabyte HTML pages in heap memory.
     */
    private static WatchScanMeta scanStreamForWatchMeta(InputStream in, int maxBytes) throws IOException {
        ByteArrayOutputStream window = new ByteArrayOutputStream(16384);
        byte[] buf = new byte[8192];
        int totalRead = 0;
        int n;
        String foundDuration = "";
        String foundDate = "";
        while (totalRead < maxBytes && (n = in.read(buf, 0, Math.min(buf.length, maxBytes - totalRead))) != -1) {
            window.write(buf, 0, n);
            totalRead += n;
            String chunkText = window.toString(StandardCharsets.UTF_8);
            if (foundDuration.isEmpty()) {
                Matcher m = LENGTH_SECONDS_PATTERN.matcher(chunkText);
                if (m.find()) {
                    long secs = Long.parseLong(m.group(1));
                    if (secs > 0) foundDuration = formatSeconds(secs);
                }
            }
            if (foundDate.isEmpty()) {
                Matcher dm = PUBLISH_DATE_PATTERN.matcher(chunkText);
                if (dm.find()) {
                    foundDate = dm.group(1);
                }
            }
            if (!foundDuration.isEmpty() && !foundDate.isEmpty()) {
                return new WatchScanMeta(foundDuration, foundDate);
            }
            // Keep only the trailing 128 bytes across chunk boundaries so memory stays <= ~8.2 KB!
            byte[] current = window.toByteArray();
            if (current.length > 8192) {
                window.reset();
                window.write(current, current.length - 128, 128);
            }
        }
        return new WatchScanMeta(foundDuration, foundDate);
    }

    private static String parseIsoDate(String publishedAt) {
        if (publishedAt == null || publishedAt.length() < 10) return "";
        Matcher m = ISO_DATE_PREFIX_PATTERN.matcher(publishedAt.trim());
        return m.find() ? m.group(1) : "";
    }

    private static String formatIsoDuration(String iso) {
        if (iso == null || iso.isBlank()) return "";
        try {
            long totalSeconds = Duration.parse(iso).getSeconds();
            return totalSeconds > 0 ? formatSeconds(totalSeconds) : "";
        } catch (Exception ignored) {
            return "";
        }
    }

    private static String formatSeconds(long totalSeconds) {
        long hours = totalSeconds / 3600;
        long minutes = (totalSeconds % 3600) / 60;
        long seconds = totalSeconds % 60;
        if (hours > 0) {
            return String.format("%d:%02d:%02d", hours, minutes, seconds);
        }
        return String.format("%d:%02d", minutes, seconds);
    }

    private static Integer parseYear(String publishedAt) {
        if (publishedAt != null && publishedAt.length() >= 4) {
            try {
                int y = Integer.parseInt(publishedAt.substring(0, 4));
                if (y >= 2005 && y <= 2100) return y;
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    private static String pickBestThumbnail(JsonNode thumbs, String videoId) {
        if (thumbs != null && thumbs.isObject()) {
            // Prefer high/standard (~480p-640p, crisp & fast) before maxres
            for (String key : new String[]{"maxres", "standard", "high", "medium", "default"}) {
                String url = thumbs.path(key).path("url").asText("").trim();
                if (!url.isEmpty()) {
                    return url;
                }
            }
        }
        return "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg";
    }
}
