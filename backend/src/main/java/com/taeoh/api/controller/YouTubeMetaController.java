package com.taeoh.api.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Admin-only YouTube metadata resolver for auto-filling song duration, title, year, and thumbnail.
 * Primary: Official YouTube Data API v3 (using YOUTUBE_API_KEY env var).
 * Fallback: Public YouTube oEmbed + watch-page lengthSeconds if API key is not configured yet.
 */
@RestController
public class YouTubeMetaController {

    private static final Pattern VIDEO_ID_PATTERN = Pattern.compile("^[a-zA-Z0-9_-]{6,32}$");
    private static final Pattern LENGTH_SECONDS_PATTERN = Pattern.compile("\"lengthSeconds\"\\s*:\\s*\"(\\d+)\"");

    public record YouTubeMetaResponse(
            String youtubeId,
            String title,
            String channelTitle,
            String duration,
            Integer releaseYear,
            String thumbnailUrl,
            String source
    ) {}

    private final ObjectMapper objectMapper;
    private final String youtubeApiKey;
    private final HttpClient httpClient;

    public YouTubeMetaController(
            ObjectMapper objectMapper,
            @Value("${app.youtube.api-key:}") String youtubeApiKey
    ) {
        this.objectMapper = objectMapper;
        this.youtubeApiKey = youtubeApiKey != null ? youtubeApiKey.trim() : "";
        this.httpClient = HttpClient.newBuilder()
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

        if (!youtubeApiKey.isEmpty()) {
            YouTubeMetaResponse fromApi = fetchFromDataApi(videoId);
            if (fromApi != null) {
                return fromApi;
            }
        }

        YouTubeMetaResponse fromFallback = fetchFromPublicFallback(videoId);
        if (fromFallback != null) {
            return fromFallback;
        }

        throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Could not fetch YouTube metadata for this video");
    }

    private YouTubeMetaResponse fetchFromDataApi(String videoId) {
        try {
            String url = "https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id="
                    + URLEncoder.encode(videoId, StandardCharsets.UTF_8)
                    + "&key=" + URLEncoder.encode(youtubeApiKey, StandardCharsets.UTF_8);

            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(6))
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) {
                return null;
            }

            JsonNode root = objectMapper.readTree(res.body());
            JsonNode items = root.path("items");
            if (!items.isArray() || items.isEmpty()) {
                return null;
            }

            JsonNode item = items.get(0);
            JsonNode snippet = item.path("snippet");
            JsonNode details = item.path("contentDetails");

            String title = snippet.path("title").asText("").trim();
            String channel = snippet.path("channelTitle").asText("").trim();
            String isoDuration = details.path("duration").asText("").trim();
            String formattedDuration = formatIsoDuration(isoDuration);
            Integer year = parseYear(snippet.path("publishedAt").asText(""));
            String thumb = pickBestThumbnail(snippet.path("thumbnails"), videoId);

            return new YouTubeMetaResponse(videoId, title, channel, formattedDuration, year, thumb, "youtube-api-v3");
        } catch (Exception ignored) {
            return null;
        }
    }

    private YouTubeMetaResponse fetchFromPublicFallback(String videoId) {
        String title = "";
        String channel = "";
        String thumb = "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg";
        String duration = "";

        try {
            String oembedUrl = "https://www.youtube.com/oembed?url="
                    + URLEncoder.encode("https://www.youtube.com/watch?v=" + videoId, StandardCharsets.UTF_8)
                    + "&format=json";
            HttpRequest oembedReq = HttpRequest.newBuilder(URI.create(oembedUrl))
                    .timeout(Duration.ofSeconds(5))
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            HttpResponse<String> oembedRes = httpClient.send(oembedReq, HttpResponse.BodyHandlers.ofString());
            if (oembedRes.statusCode() == 200) {
                JsonNode node = objectMapper.readTree(oembedRes.body());
                title = node.path("title").asText("").trim();
                channel = node.path("author_name").asText("").trim();
                String oembedThumb = node.path("thumbnail_url").asText("").trim();
                if (!oembedThumb.isEmpty()) {
                    thumb = oembedThumb;
                }
            }
        } catch (Exception ignored) {
            // Continue to watch-page duration lookup
        }

        try {
            HttpRequest pageReq = HttpRequest.newBuilder(URI.create("https://www.youtube.com/watch?v=" + videoId))
                    .timeout(Duration.ofSeconds(6))
                    .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
                    .header("Accept-Language", "en-US,en;q=0.9")
                    .GET()
                    .build();
            HttpResponse<String> pageRes = httpClient.send(pageReq, HttpResponse.BodyHandlers.ofString());
            if (pageRes.statusCode() == 200 && pageRes.body() != null) {
                Matcher m = LENGTH_SECONDS_PATTERN.matcher(pageRes.body());
                if (m.find()) {
                    long secs = Long.parseLong(m.group(1));
                    if (secs > 0) {
                        duration = formatSeconds(secs);
                    }
                }
            }
        } catch (Exception ignored) {
            // Duration stays empty if watch page is rate-limited
        }

        if (title.isEmpty() && duration.isEmpty()) {
            return null;
        }
        return new YouTubeMetaResponse(videoId, title, channel, duration, null, thumb, "public-fallback");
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
