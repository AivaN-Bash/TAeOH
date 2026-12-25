package com.taeoh.api.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.taeoh.api.dto.CatalogDtos;
import com.taeoh.api.entity.SiteSetting;
import com.taeoh.api.repository.SiteSettingRepository;
import com.taeoh.api.service.CatalogCacheService;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
public class SiteCopyController {

    private final SiteSettingRepository siteSettingRepository;
    private final CatalogCacheService catalogCacheService;
    private final ObjectMapper objectMapper;

    public SiteCopyController(
            SiteSettingRepository siteSettingRepository,
            CatalogCacheService catalogCacheService,
            ObjectMapper objectMapper
    ) {
        this.siteSettingRepository = siteSettingRepository;
        this.catalogCacheService = catalogCacheService;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/api/site-copy")
    public Map<String, String> getSiteCopy() {
        return catalogCacheService.getSiteCopyWithComputed();
    }

    @PutMapping("/api/admin/site-copy")
    @Transactional
    public Map<String, String> updateSiteCopy(@RequestBody Map<String, String> updates) {
        if (updates == null || updates.isEmpty() || updates.size() > 60) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid site copy payload");
        }

        Map<String, String> persistable = new LinkedHashMap<>();
        for (Map.Entry<String, String> entry : updates.entrySet()) {
            String key = entry.getKey();
            String val = entry.getValue();
            if (CatalogCacheService.NEAREST_UPCOMING_EVENT_ID_KEY.equals(key)
                    || "upcomingEventsTableSeeded".equals(key)) {
                continue;
            }
            if (key == null
                    || key.isBlank()
                    || key.length() > 120
                    || "__proto__".equals(key)
                    || "constructor".equals(key)
                    || "prototype".equals(key)
                    || !key.matches("^[a-zA-Z0-9_.-]+$")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid setting key");
            }
            int maxLen = key.endsWith("ImageUrl") ? 850_000 : key.endsWith("Json") ? 1_200_000 : 2000;
            if (val == null || val.length() > maxLen) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Setting value too long");
            }
            if (key.endsWith("Json") && !val.isBlank()) {
                try {
                    objectMapper.readTree(val);
                } catch (Exception ex) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid JSON setting value");
                }
            }
            if (key.endsWith("ImageUrl") && !val.isBlank() && !CatalogDtos.isSafeImageUri(val)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid or unsafe image URL");
            }
            persistable.put(key, val);
        }

        if (!persistable.isEmpty()) {
            Map<String, SiteSetting> existingByKey = new HashMap<>();
            for (SiteSetting existing : siteSettingRepository.findAllById(persistable.keySet())) {
                existingByKey.put(existing.getKey(), existing);
            }

            List<SiteSetting> toSave = new ArrayList<>(persistable.size());
            for (Map.Entry<String, String> entry : persistable.entrySet()) {
                SiteSetting entity = existingByKey.getOrDefault(
                        entry.getKey(),
                        new SiteSetting(entry.getKey(), entry.getValue())
                );
                entity.setValue(entry.getValue());
                toSave.add(entity);
            }
            siteSettingRepository.saveAll(toSave);
            catalogCacheService.invalidateSiteSettings();
        }

        Map<String, String> response = new LinkedHashMap<>(persistable);
        if (persistable.containsKey(CatalogCacheService.UPCOMING_EVENTS_KEY)) {
            String nearestId = catalogCacheService.resolveNearestUpcomingEventId(
                    persistable.get(CatalogCacheService.UPCOMING_EVENTS_KEY)
            );
            response.put(CatalogCacheService.NEAREST_UPCOMING_EVENT_ID_KEY, nearestId != null ? nearestId : "");
        }
        return response;
    }
}
