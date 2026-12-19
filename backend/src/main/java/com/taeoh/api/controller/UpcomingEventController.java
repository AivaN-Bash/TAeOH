package com.taeoh.api.controller;

import com.taeoh.api.dto.CatalogDtos.UpcomingEventRequest;
import com.taeoh.api.entity.SiteSetting;
import com.taeoh.api.entity.UpcomingEventItem;
import com.taeoh.api.repository.SiteSettingRepository;
import com.taeoh.api.repository.UpcomingEventRepository;
import com.taeoh.api.service.CatalogCacheService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
public class UpcomingEventController {

    private static final int MAX_UPCOMING_EVENTS = 30;

    private final UpcomingEventRepository upcomingEventRepository;
    private final SiteSettingRepository siteSettingRepository;
    private final CatalogCacheService catalogCacheService;

    public UpcomingEventController(
            UpcomingEventRepository upcomingEventRepository,
            SiteSettingRepository siteSettingRepository,
            CatalogCacheService catalogCacheService
    ) {
        this.upcomingEventRepository = upcomingEventRepository;
        this.siteSettingRepository = siteSettingRepository;
        this.catalogCacheService = catalogCacheService;
    }

    @GetMapping("/api/upcoming-events")
    public List<UpcomingEventItem> listUpcomingEvents() {
        return catalogCacheService.getUpcomingEvents();
    }

    @PostMapping("/api/admin/upcoming-events")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public UpcomingEventItem createUpcomingEvent(@Valid @RequestBody UpcomingEventRequest request) {
        if (upcomingEventRepository.count() >= MAX_UPCOMING_EVENTS) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Maximum of " + MAX_UPCOMING_EVENTS + " upcoming events reached"
            );
        }
        UpcomingEventItem item = new UpcomingEventItem();
        applyRequest(item, request);
        UpcomingEventItem saved = upcomingEventRepository.save(item);
        markUpcomingTableSeeded();
        catalogCacheService.invalidateUpcomingEvents();
        return saved;
    }

    @PutMapping("/api/admin/upcoming-events/{id}")
    @Transactional
    public UpcomingEventItem updateUpcomingEvent(
            @PathVariable Long id,
            @Valid @RequestBody UpcomingEventRequest request
    ) {
        UpcomingEventItem item = upcomingEventRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Upcoming event not found"));
        applyRequest(item, request);
        UpcomingEventItem saved = upcomingEventRepository.save(item);
        markUpcomingTableSeeded();
        catalogCacheService.invalidateUpcomingEvents();
        return saved;
    }

    @DeleteMapping("/api/admin/upcoming-events/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteUpcomingEvent(@PathVariable Long id) {
        UpcomingEventItem existing = upcomingEventRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Upcoming event not found"));
        upcomingEventRepository.delete(existing);
        markUpcomingTableSeeded();
        catalogCacheService.invalidateUpcomingEvents();
    }

    private void markUpcomingTableSeeded() {
        SiteSetting flag = siteSettingRepository.findById("upcomingEventsTableSeeded")
                .orElseGet(() -> new SiteSetting("upcomingEventsTableSeeded", "true"));
        flag.setValue("true");
        siteSettingRepository.save(flag);
        catalogCacheService.invalidateSiteSettings();
    }

    private static void applyRequest(UpcomingEventItem item, UpcomingEventRequest request) {
        item.setTitle(request.title().trim());
        item.setEventDate(request.eventDate().trim().replace(' ', 'T'));
        String sub = request.subtitle() != null ? request.subtitle().trim() : "";
        item.setSubtitle(sub.isEmpty() ? "YouTube Live" : sub);
        item.setImageUrl(request.imageUrl().trim());
        String label = request.ctaLabel() != null ? request.ctaLabel().trim() : "";
        item.setCtaLabel(label.isEmpty() ? "Set Reminder" : label);
        item.setCtaUrl(request.ctaUrl().trim());
    }
}
