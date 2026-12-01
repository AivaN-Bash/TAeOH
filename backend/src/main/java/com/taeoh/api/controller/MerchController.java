package com.taeoh.api.controller;

import com.taeoh.api.dto.CatalogDtos.FeaturedToggleRequest;
import com.taeoh.api.dto.CatalogDtos.MerchRequest;
import com.taeoh.api.dto.CatalogDtos.OrderRequest;
import com.taeoh.api.dto.CatalogDtos.ReassignCategoryRequest;
import com.taeoh.api.entity.MerchItem;
import com.taeoh.api.repository.MerchItemRepository;
import com.taeoh.api.service.CatalogCacheService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

@RestController
public class MerchController {

    private static final int HIDDEN_ORDER = 9999;

    private final MerchItemRepository merchItemRepository;
    private final CatalogCacheService catalogCacheService;

    public MerchController(MerchItemRepository merchItemRepository, CatalogCacheService catalogCacheService) {
        this.merchItemRepository = merchItemRepository;
        this.catalogCacheService = catalogCacheService;
    }

    @GetMapping("/api/merch")
    public List<MerchItem> listMerch() {
        return catalogCacheService.getMerch();
    }

    @PostMapping("/api/admin/merch")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public MerchItem createMerch(@Valid @RequestBody MerchRequest request) {
        boolean isFeatured = request.featured() == null || request.featured();
        MerchItem item = new MerchItem();
        item.setName(request.name().trim());
        item.setEditionLabel(request.editionLabel() != null && !request.editionLabel().isBlank()
                ? request.editionLabel().trim()
                : "LIMITED EDITION");
        if (request.category() != null && !request.category().isBlank()) {
            item.setCategory(request.category().trim());
        } else if (item.getCategory() == null || item.getCategory().isBlank()) {
            item.setCategory("Collectibles");
        }
        item.setDescription(request.description().trim());
        item.setPrice(request.price().trim());
        item.setStatus(request.status().trim());
        item.setImageUrl(request.imageUrl().trim());
        item.setGoogleFormUrl(request.googleFormUrl().trim());
        item.setFeatured(isFeatured);

        if (!isFeatured) {
            item.setDisplayOrder(HIDDEN_ORDER);
        } else if (request.displayOrder() != null && request.displayOrder() < HIDDEN_ORDER) {
            item.setDisplayOrder(request.displayOrder());
        } else {
            item.setDisplayOrder((int) merchItemRepository.countByFeaturedTrue() + 1);
        }

        MerchItem saved = merchItemRepository.save(item);
        if (isFeatured && request.displayOrder() != null) {
            repackFeaturedMerch(saved.getId(), request.displayOrder());
        }
        catalogCacheService.invalidateMerch();
        return saved;
    }

    @PutMapping("/api/admin/merch/{id}")
    @Transactional
    public MerchItem updateMerch(@PathVariable Long id, @Valid @RequestBody MerchRequest request) {
        MerchItem item = merchItemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Merch item not found"));

        boolean wasFeatured = item.isFeatured();
        boolean nextFeatured = request.featured() != null ? request.featured() : wasFeatured;

        item.setName(request.name().trim());
        item.setEditionLabel(request.editionLabel() != null && !request.editionLabel().isBlank()
                ? request.editionLabel().trim()
                : "LIMITED EDITION");
        if (request.category() != null && !request.category().isBlank()) {
            item.setCategory(request.category().trim());
        } else if (item.getCategory() == null || item.getCategory().isBlank()) {
            item.setCategory("Collectibles");
        }
        item.setDescription(request.description().trim());
        item.setPrice(request.price().trim());
        item.setStatus(request.status().trim());
        item.setImageUrl(request.imageUrl().trim());
        item.setGoogleFormUrl(request.googleFormUrl().trim());
        item.setFeatured(nextFeatured);

        if (!nextFeatured) {
            item.setDisplayOrder(HIDDEN_ORDER);
            MerchItem saved = merchItemRepository.save(item);
            if (wasFeatured) {
                repackFeaturedMerch(null, null);
            }
            catalogCacheService.invalidateMerch();
            return saved;
        }

        if (!wasFeatured && (request.displayOrder() == null || request.displayOrder() >= HIDDEN_ORDER)) {
            item.setDisplayOrder((int) merchItemRepository.countByFeaturedTrue() + 1);
        } else if (request.displayOrder() != null && request.displayOrder() < HIDDEN_ORDER) {
            item.setDisplayOrder(request.displayOrder());
        }

        MerchItem saved = merchItemRepository.save(item);
        repackFeaturedMerch(
                request.displayOrder() != null && request.displayOrder() < HIDDEN_ORDER ? saved.getId() : null,
                request.displayOrder()
        );
        catalogCacheService.invalidateMerch();
        return saved;
    }

    @PatchMapping("/api/admin/merch/{id}/featured")
    @Transactional
    public MerchItem toggleFeatured(@PathVariable Long id, @RequestBody FeaturedToggleRequest request) {
        List<MerchItem> all = merchItemRepository.findAllByOrderByDisplayOrderAscIdAsc();
        MerchItem target = null;
        List<MerchItem> featured = new ArrayList<>();

        for (MerchItem m : all) {
            if (m.getId().equals(id)) {
                target = m;
            } else if (m.isFeatured()) {
                featured.add(m);
            }
        }
        if (target == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Merch item not found");
        }

        boolean nextFeatured = request.featured();
        List<MerchItem> dirty = new ArrayList<>();

        if (target.isFeatured() != nextFeatured) {
            target.setFeatured(nextFeatured);
            dirty.add(target);
        }

        if (nextFeatured) {
            featured.add(target);
        } else if (!Objects.equals(target.getDisplayOrder(), HIDDEN_ORDER)) {
            target.setDisplayOrder(HIDDEN_ORDER);
            if (!dirty.contains(target)) {
                dirty.add(target);
            }
        }

        for (int i = 0; i < featured.size(); i++) {
            MerchItem m = featured.get(i);
            int expectedOrder = i + 1;
            if (!Objects.equals(m.getDisplayOrder(), expectedOrder)) {
                m.setDisplayOrder(expectedOrder);
                if (!dirty.contains(m)) {
                    dirty.add(m);
                }
            }
        }

        if (!dirty.isEmpty()) {
            merchItemRepository.saveAll(dirty);
        }
        catalogCacheService.invalidateMerch();
        return target;
    }

    @PatchMapping("/api/admin/merch/{id}/order")
    @Transactional
    public MerchItem updateOrder(@PathVariable Long id, @Valid @RequestBody OrderRequest request) {
        List<MerchItem> all = merchItemRepository.findAllByOrderByDisplayOrderAscIdAsc();
        List<MerchItem> featured = new ArrayList<>();
        MerchItem target = null;
        for (MerchItem m : all) {
            if (m.getId().equals(id)) {
                target = m;
            }
            if (m.isFeatured()) {
                featured.add(m);
            }
        }
        if (target == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Merch item not found");
        }
        if (!target.isFeatured() || featured.size() <= 1) {
            return target;
        }

        int oldIdx = -1;
        int[] nextOrders = new int[featured.size()];
        for (int i = 0; i < featured.size(); i++) {
            nextOrders[i] = i + 1;
            if (featured.get(i).getId().equals(id)) {
                oldIdx = i;
            }
        }

        int newIdx = Math.max(0, Math.min(featured.size() - 1, request.displayOrder() - 1));
        if (oldIdx >= 0 && newIdx != oldIdx) {
            nextOrders[oldIdx] = newIdx + 1;
            nextOrders[newIdx] = oldIdx + 1;
        }

        List<MerchItem> dirty = new ArrayList<>();
        for (int i = 0; i < featured.size(); i++) {
            MerchItem m = featured.get(i);
            if (!Objects.equals(m.getDisplayOrder(), nextOrders[i])) {
                m.setDisplayOrder(nextOrders[i]);
                dirty.add(m);
            }
        }
        if (!dirty.isEmpty()) {
            merchItemRepository.saveAll(dirty);
        }
        catalogCacheService.invalidateMerch();
        return target;
    }

    @PostMapping("/api/admin/merch/reassign-category")
    @Transactional
    public List<MerchItem> reassignCategory(@Valid @RequestBody ReassignCategoryRequest request) {
        String fromCat = request.fromCategory().trim();
        String toCat = request.toCategory().trim();
        java.util.Set<Long> explicitIds = request.itemIds() != null
                ? new java.util.HashSet<>(request.itemIds())
                : java.util.Set.of();

        List<MerchItem> all = merchItemRepository.findAllByOrderByDisplayOrderAscIdAsc();
        List<MerchItem> dirty = new ArrayList<>();
        for (MerchItem item : all) {
            boolean matchesCategory = item.getCategory() != null
                    && item.getCategory().trim().equalsIgnoreCase(fromCat);
            boolean matchesId = item.getId() != null && explicitIds.contains(item.getId());
            if (matchesCategory || matchesId) {
                item.setCategory(toCat);
                dirty.add(item);
            }
        }
        if (!dirty.isEmpty()) {
            merchItemRepository.saveAll(dirty);
            catalogCacheService.invalidateMerch();
        }
        return all;
    }

    @DeleteMapping("/api/admin/merch/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteMerch(@PathVariable Long id) {
        MerchItem existing = merchItemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Merch item not found"));
        boolean wasFeatured = existing.isFeatured();
        merchItemRepository.delete(existing);
        if (wasFeatured) {
            repackFeaturedMerch(null, null);
        }
        catalogCacheService.invalidateMerch();
        return;
    }

    private void repackFeaturedMerch(Long pinnedId, Integer requestedPos) {
        List<MerchItem> all = merchItemRepository.findAllByOrderByDisplayOrderAscIdAsc();
        List<MerchItem> featured = new ArrayList<>();
        MerchItem pinned = null;
        for (MerchItem m : all) {
            if (!m.isFeatured()) continue;
            if (pinnedId != null && m.getId().equals(pinnedId)) {
                pinned = m;
            } else {
                featured.add(m);
            }
        }
        if (pinned != null && requestedPos != null) {
            int idx = Math.max(0, Math.min(featured.size(), requestedPos - 1));
            featured.add(idx, pinned);
        }
        List<MerchItem> dirty = new ArrayList<>();
        for (int i = 0; i < featured.size(); i++) {
            MerchItem m = featured.get(i);
            int expected = i + 1;
            if (!Objects.equals(m.getDisplayOrder(), expected)) {
                m.setDisplayOrder(expected);
                dirty.add(m);
            }
        }
        if (!dirty.isEmpty()) {
            merchItemRepository.saveAll(dirty);
        }
    }
}
