package com.taeoh.api.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.taeoh.api.entity.SiteSetting;
import com.taeoh.api.repository.SiteSettingRepository;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
public class SiteCopyController {

    private static final String UPCOMING_EVENTS_KEY = "upcomingEventsJson";
    private static final String NEAREST_UPCOMING_EVENT_ID_KEY = "nearestUpcomingEventId";
    private static final ZoneId EVENT_ZONE = ZoneId.of("Asia/Bangkok");

    private final SiteSettingRepository siteSettingRepository;
    private final ObjectMapper objectMapper;

    public SiteCopyController(SiteSettingRepository siteSettingRepository, ObjectMapper objectMapper) {
        this.siteSettingRepository = siteSettingRepository;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/api/site-copy")
    public Map<String, String> getSiteCopy() {
        Map<String, String> copy = new LinkedHashMap<>();
        for (SiteSetting setting : siteSettingRepository.findAll()) {
            copy.put(setting.getKey(), setting.getValue());
        }
        String nearestId = resolveNearestUpcomingEventId(copy.get(UPCOMING_EVENTS_KEY));
        if (nearestId != null) {
            copy.put(NEAREST_UPCOMING_EVENT_ID_KEY, nearestId);
        }
        return copy;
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
            if (NEAREST_UPCOMING_EVENT_ID_KEY.equals(key)) {
                // Server-computed metadata — never persisted to DB
                continue;
            }
            if (key == null || key.isBlank() || key.length() > 120 || !key.matches("^[a-zA-Z0-9_.-]+$")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid setting key");
            }
            int maxLen = key.endsWith("ImageUrl") ? 500_000 : key.endsWith("Json") ? 1_000_000 : 2000;
            if (val == null || val.length() > maxLen) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Setting value too long");
            }
            persistable.put(key, val);
        }

        if (!persistable.isEmpty()) {
            // Single batch fetch + single batch save (2 DB round-trips instead of 2N+1)
            Map<String, SiteSetting> existingByKey = new HashMap<>();
            for (SiteSetting existing : siteSettingRepository.findAllById(persistable.keySet())) {
                existingByKey.put(existing.getKey(), existing);
            }

            List<SiteSetting> toSave = new ArrayList<>(persistable.size());
            for (Map.Entry<String, String> entry : persistable.entrySet()) {
                SiteSetting entity = existingByKey.getOrDefault(entry.getKey(), new SiteSetting(entry.getKey(), entry.getValue()));
                entity.setValue(entry.getValue());
                toSave.add(entity);
            }
            siteSettingRepository.saveAll(toSave);
        }

        Map<String, String> response = new LinkedHashMap<>(persistable);
        if (persistable.containsKey(UPCOMING_EVENTS_KEY)) {
            String nearestId = resolveNearestUpcomingEventId(persistable.get(UPCOMING_EVENTS_KEY));
            response.put(NEAREST_UPCOMING_EVENT_ID_KEY, nearestId != null ? nearestId : "");
        }
        return response;
    }

    /**
     * Parses upcomingEventsJson on the server and returns the ID of the nearest future event
     * relative to current server time (Asia/Bangkok for local ISO timestamps).
     */
    private String resolveNearestUpcomingEventId(String upcomingEventsJson) {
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
}
