package com.taeoh.api.controller;

import com.taeoh.api.entity.SiteSetting;
import com.taeoh.api.repository.SiteSettingRepository;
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

    public SiteCopyController(SiteSettingRepository siteSettingRepository) {
        this.siteSettingRepository = siteSettingRepository;
    }

    @GetMapping("/api/site-copy")
    public Map<String, String> getSiteCopy() {
        Map<String, String> copy = new LinkedHashMap<>();
        for (SiteSetting setting : siteSettingRepository.findAll()) {
            copy.put(setting.getKey(), setting.getValue());
        }
        return copy;
    }

    @PutMapping("/api/admin/site-copy")
    @Transactional
    public Map<String, String> updateSiteCopy(@RequestBody Map<String, String> updates) {
        if (updates == null || updates.isEmpty() || updates.size() > 60) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid site copy payload");
        }

        for (Map.Entry<String, String> entry : updates.entrySet()) {
            String key = entry.getKey();
            String val = entry.getValue();
            if (key == null || key.isBlank() || key.length() > 120 || !key.matches("^[a-zA-Z0-9_.-]+$")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid setting key");
            }
            int maxLen = key.endsWith("ImageUrl") ? 500_000 : key.endsWith("Json") ? 1_000_000 : 2000;
            if (val == null || val.length() > maxLen) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Setting value too long");
            }
        }

        // Single batch fetch + single batch save (2 DB round-trips instead of 2N+1)
        Map<String, SiteSetting> existingByKey = new HashMap<>();
        for (SiteSetting existing : siteSettingRepository.findAllById(updates.keySet())) {
            existingByKey.put(existing.getKey(), existing);
        }

        List<SiteSetting> toSave = new ArrayList<>(updates.size());
        for (Map.Entry<String, String> entry : updates.entrySet()) {
            SiteSetting entity = existingByKey.getOrDefault(entry.getKey(), new SiteSetting(entry.getKey(), entry.getValue()));
            entity.setValue(entry.getValue());
            toSave.add(entity);
        }
        siteSettingRepository.saveAll(toSave);

        return updates;
    }
}
