package com.taeoh.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;

public class CatalogDtos {

    public record SongRequest(
            @NotBlank String title,
            @NotBlank String artist,
            @NotBlank String duration,
            @NotBlank
            @Pattern(regexp = "^[a-zA-Z0-9_-]{6,32}$", message = "must be a valid YouTube video ID")
            String youtubeId,
            @NotBlank String coverUrl,
            @NotEmpty List<String> categories,
            Integer releaseYear,
            Boolean featured,
            @Min(1) @Max(9999) Integer displayOrder
    ) {}

    public record MerchRequest(
            @NotBlank String name,
            String editionLabel,
            @NotBlank String description,
            @NotBlank String price,
            @NotBlank
            @Pattern(
                    regexp = "^(AVAILABLE|PRE_ORDER|LIMITED|COMING_SOON|SOLD_OUT)$",
                    message = "must be AVAILABLE, PRE_ORDER, LIMITED, COMING_SOON, or SOLD_OUT"
            )
            String status,
            @NotBlank String imageUrl,
            @NotBlank
            @Pattern(regexp = "^https?://.+", message = "must be a valid http(s) URL")
            String googleFormUrl,
            Boolean featured,
            @Min(1) @Max(9999) Integer displayOrder
    ) {}

    public record FeaturedToggleRequest(boolean featured) {}

    public record OrderRequest(@NotNull @Min(1) @Max(9999) Integer displayOrder) {}
}
