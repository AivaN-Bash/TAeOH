package com.taeoh.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

public class CatalogDtos {

    private static final String SAFE_IMAGE_URL_REGEX =
            "^\\s*(?:/[^\\s]*|https?://[^\\s]+|data:image/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\\r\\n]+)\\s*$";

    public record SongRequest(
            @NotBlank @Size(max = 200) String title,
            @NotBlank @Size(max = 160) String artist,
            @NotBlank @Size(max = 24) String duration,
            @NotBlank
            @Pattern(regexp = "^[a-zA-Z0-9_-]{6,32}$", message = "must be a valid YouTube video ID")
            String youtubeId,
            @NotBlank
            @Size(max = 600_000)
            @Pattern(regexp = SAFE_IMAGE_URL_REGEX, message = "must be a safe image path, http(s) URL, or data:image URI")
            String coverUrl,
            @NotEmpty @Size(max = 10) List<@NotBlank @Size(max = 40) String> categories,
            @Min(2000) @Max(2100) Integer releaseYear,
            Boolean featured,
            @Min(1) @Max(9999) Integer displayOrder
    ) {}

    public record MerchRequest(
            @NotBlank @Size(max = 200) String name,
            @Size(max = 80) String editionLabel,
            @NotBlank @Size(max = 2000) String description,
            @NotBlank @Size(max = 60) String price,
            @NotBlank
            @Pattern(
                    regexp = "^(AVAILABLE|PRE_ORDER|LIMITED|COMING_SOON|SOLD_OUT)$",
                    message = "must be AVAILABLE, PRE_ORDER, LIMITED, COMING_SOON, or SOLD_OUT"
            )
            String status,
            @NotBlank
            @Size(max = 600_000)
            @Pattern(regexp = SAFE_IMAGE_URL_REGEX, message = "must be a safe image path, http(s) URL, or data:image URI")
            String imageUrl,
            @NotBlank
            @Size(max = 1000)
            @Pattern(regexp = "^\\s*https?://[^\\s]+\\s*$", message = "must be a valid http(s) URL")
            String googleFormUrl,
            Boolean featured,
            @Min(1) @Max(9999) Integer displayOrder
    ) {}

    public record FeaturedToggleRequest(boolean featured) {}

    public record OrderRequest(@NotNull @Min(1) @Max(9999) Integer displayOrder) {}
}
