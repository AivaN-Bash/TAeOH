package com.taeoh.api.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Locale;

public class CatalogDtos {

    /**
     * O(1) prefix check for image URLs and data:image URIs — avoids running regex backtracking
     * over multi-hundred-KB base64 strings while strictly blocking javascript:/data:text/html XSS.
     */
    public static boolean isSafeImageUri(String raw) {
        if (raw == null) return false;
        String trimmed = raw.trim();
        if (trimmed.isEmpty() || trimmed.length() > 850_000) return false;

        if (trimmed.startsWith("data:")) {
            int comma = trimmed.indexOf(',');
            if (comma <= 5 || comma > 64) return false;
            String header = trimmed.substring(0, comma).toLowerCase(Locale.ROOT);
            return header.equals("data:image/webp;base64")
                    || header.equals("data:image/png;base64")
                    || header.equals("data:image/jpeg;base64")
                    || header.equals("data:image/jpg;base64")
                    || header.equals("data:image/gif;base64");
        }

        if (trimmed.indexOf('<') >= 0 || trimmed.indexOf('>') >= 0 || trimmed.indexOf('"') >= 0 || trimmed.indexOf('\'') >= 0) {
            return false;
        }
        for (int i = 0; i < trimmed.length(); i++) {
            char ch = trimmed.charAt(i);
            if (ch <= 0x20 || ch == 0x7f || Character.isWhitespace(ch)) return false;
        }
        String lower = trimmed.toLowerCase(Locale.ROOT);
        return (lower.startsWith("/") && !lower.startsWith("//"))
                || lower.startsWith("https://")
                || lower.startsWith("http://");
    }

    public record SongRequest(
            @NotBlank @Size(max = 200) String title,
            @NotBlank @Size(max = 160) String artist,
            @NotBlank @Size(max = 24) String duration,
            @NotBlank
            @Pattern(regexp = "^[a-zA-Z0-9_-]{6,32}$", message = "must be a valid YouTube video ID")
            String youtubeId,
            @NotBlank @Size(max = 850_000) String coverUrl,
            @NotEmpty @Size(max = 10) List<@NotBlank @Size(max = 40) String> categories,
            @Min(2000) @Max(2100) Integer releaseYear,
            @Pattern(regexp = "^(?:\\d{4}-\\d{2}-\\d{2})?$", message = "releaseDate must be YYYY-MM-DD")
            String releaseDate,
            Boolean featured,
            @Min(1) @Max(9999) Integer displayOrder
    ) {
        @AssertTrue(message = "coverUrl must be a safe /path, http(s) URL, or data:image base64 URI")
        public boolean isCoverUrlSafe() {
            return isSafeImageUri(coverUrl);
        }
    }

    public record MerchRequest(
            @NotBlank @Size(max = 200) String name,
            @Size(max = 120) String editionLabel,
            @Size(max = 60) String category,
            @Size(max = 3) List<@NotBlank @Size(max = 60) String> categories,
            @NotBlank @Size(max = 2000) String description,
            @NotBlank @Size(max = 60) String price,
            @Pattern(
                    regexp = "^(AVAILABLE|PRE_ORDER|LIMITED|COMING_SOON|SOLD_OUT)$",
                    message = "must be AVAILABLE, PRE_ORDER, LIMITED, COMING_SOON, or SOLD_OUT"
            )
            String status,
            @Size(max = 3)
            List<@NotBlank @Pattern(
                    regexp = "^(AVAILABLE|PRE_ORDER|LIMITED|COMING_SOON|SOLD_OUT)$",
                    message = "must be AVAILABLE, PRE_ORDER, LIMITED, COMING_SOON, or SOLD_OUT"
            ) String> statuses,
            @NotBlank @Size(max = 850_000) String imageUrl,
            @NotBlank
            @Size(max = 1000)
            @Pattern(regexp = "^\\s*https?://[^\\s]+\\s*$", message = "must be a valid http(s) URL")
            String googleFormUrl,
            Boolean featured,
            @Min(1) @Max(9999) Integer displayOrder
    ) {
        @AssertTrue(message = "imageUrl must be a safe /path, http(s) URL, or data:image base64 URI")
        public boolean isImageUrlSafe() {
            return isSafeImageUri(imageUrl);
        }

        @AssertTrue(message = "at least one valid merch status is required")
        public boolean hasValidStatus() {
            boolean hasList = statuses != null && !statuses.isEmpty();
            boolean hasSingle = status != null && !status.isBlank();
            return hasList || hasSingle;
        }
    }

    public record FeaturedToggleRequest(@NotNull Boolean featured) {}

    public record OrderRequest(@NotNull @Min(1) @Max(9999) Integer displayOrder) {}

    public record ReassignCategoryRequest(
            @NotBlank @Size(max = 60) String fromCategory,
            @NotBlank @Size(max = 60) String toCategory,
            List<Long> itemIds
    ) {}

    public record UpcomingEventRequest(
            @NotBlank @Size(max = 200) String title,
            @NotBlank
            @Pattern(
                    regexp = "^\\d{4}-\\d{2}-\\d{2}[T ]\\d{2}:\\d{2}(?::\\d{2})?$",
                    message = "eventDate must be YYYY-MM-DDTHH:mm"
            )
            String eventDate,
            @Size(max = 200) String subtitle,
            @NotBlank @Size(max = 850_000) String imageUrl,
            @Size(max = 80) String ctaLabel,
            @NotBlank
            @Size(max = 1000)
            @Pattern(regexp = "^\\s*(?:https?://[^\\s]+|/(?:[^/\\s][^\\s]*)?)\\s*$", message = "must be a valid http(s) URL or /path")
            String ctaUrl
    ) {
        @AssertTrue(message = "imageUrl must be a safe /path, http(s) URL, or data:image base64 URI")
        public boolean isImageUrlSafe() {
            return isSafeImageUri(imageUrl);
        }
    }
}
