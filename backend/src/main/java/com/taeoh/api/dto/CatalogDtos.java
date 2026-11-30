package com.taeoh.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;

public class CatalogDtos {

    public record SongRequest(
            @NotBlank String title,
            @NotBlank String artist,
            @NotBlank String duration,
            @NotBlank String youtubeId,
            @NotBlank String coverUrl,
            @NotEmpty List<String> categories,
            Integer releaseYear,
            Boolean featured
    ) {}

    public record MerchRequest(
            @NotBlank String name,
            @NotBlank String editionLabel,
            @NotBlank String description,
            @NotBlank String price,
            @NotBlank String status,
            @NotBlank String imageUrl,
            @NotBlank String googleFormUrl,
            Boolean featured
    ) {}

    public record FeaturedToggleRequest(boolean featured) {}
}
