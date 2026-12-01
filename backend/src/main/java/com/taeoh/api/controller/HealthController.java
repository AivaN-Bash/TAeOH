package com.taeoh.api.controller;

import com.taeoh.api.service.CatalogCacheService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.Map;

@RestController
public class HealthController {

    private final CatalogCacheService catalogCacheService;

    public HealthController(CatalogCacheService catalogCacheService) {
        this.catalogCacheService = catalogCacheService;
    }

    @GetMapping("/api/health")
    public Map<String, String> health() {
        return Map.of(
                "status", "ok",
                "service", "taeoh-api",
                "cacheMode", catalogCacheService.isHeapUnderPressure() ? "db-direct" : "ram-soft"
        );
    }
}
