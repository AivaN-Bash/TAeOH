package com.taeoh.api.controller;

import com.taeoh.api.dto.CatalogDtos.FeaturedToggleRequest;
import com.taeoh.api.dto.CatalogDtos.MerchRequest;
import com.taeoh.api.dto.CatalogDtos.OrderRequest;
import com.taeoh.api.entity.MerchItem;
import com.taeoh.api.repository.MerchItemRepository;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;

@RestController
public class MerchController {

    private final MerchItemRepository merchItemRepository;

    public MerchController(MerchItemRepository merchItemRepository) {
        this.merchItemRepository = merchItemRepository;
    }

    @GetMapping("/api/merch")
    public List<MerchItem> listMerch() {
        return merchItemRepository.findAllByOrderByDisplayOrderAscIdAsc();
    }

    @PostMapping("/api/admin/merch")
    @ResponseStatus(HttpStatus.CREATED)
    public MerchItem createMerch(@Valid @RequestBody MerchRequest request) {
        MerchItem item = new MerchItem();
        item.setName(request.name());
        item.setEditionLabel(request.editionLabel() != null && !request.editionLabel().isBlank() ? request.editionLabel() : "LIMITED EDITION");
        item.setDescription(request.description());
        item.setPrice(request.price());
        item.setStatus(request.status());
        item.setImageUrl(request.imageUrl());
        item.setGoogleFormUrl(request.googleFormUrl());
        item.setFeatured(request.featured() == null || request.featured());
        item.setDisplayOrder(request.displayOrder() != null ? request.displayOrder() : (int) merchItemRepository.count() + 1);
        return merchItemRepository.save(item);
    }

    @PutMapping("/api/admin/merch/{id}")
    public MerchItem updateMerch(@PathVariable Long id, @Valid @RequestBody MerchRequest request) {
        MerchItem item = merchItemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Merch item not found"));
        item.setName(request.name());
        item.setEditionLabel(request.editionLabel() != null && !request.editionLabel().isBlank() ? request.editionLabel() : "LIMITED EDITION");
        item.setDescription(request.description());
        item.setPrice(request.price());
        item.setStatus(request.status());
        item.setImageUrl(request.imageUrl());
        item.setGoogleFormUrl(request.googleFormUrl());
        if (request.featured() != null) {
            item.setFeatured(request.featured());
        }
        if (request.displayOrder() != null) {
            item.setDisplayOrder(request.displayOrder());
        }
        return merchItemRepository.save(item);
    }

    @PatchMapping("/api/admin/merch/{id}/featured")
    @Transactional
    public MerchItem toggleFeatured(@PathVariable Long id, @RequestBody FeaturedToggleRequest request) {
        MerchItem target = merchItemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Merch item not found"));
        boolean nextFeatured = request.featured();
        target.setFeatured(nextFeatured);

        List<MerchItem> all = merchItemRepository.findAllByOrderByDisplayOrderAscIdAsc();
        List<MerchItem> featured = new ArrayList<>();
        for (MerchItem m : all) {
            if (m.getId().equals(id)) {
                m.setFeatured(nextFeatured);
            }
            if (m.isFeatured() && !m.getId().equals(id)) {
                featured.add(m);
            }
        }
        if (nextFeatured) {
            featured.add(target);
        } else {
            target.setDisplayOrder(9999);
            merchItemRepository.save(target);
        }

        for (int i = 0; i < featured.size(); i++) {
            featured.get(i).setDisplayOrder(i + 1);
        }
        merchItemRepository.saveAll(featured);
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
        for (int i = 0; i < featured.size(); i++) {
            featured.get(i).setDisplayOrder(i + 1);
            if (featured.get(i).getId().equals(id)) {
                oldIdx = i;
            }
        }

        int newIdx = Math.max(0, Math.min(featured.size() - 1, request.displayOrder() - 1));
        if (oldIdx >= 0 && newIdx != oldIdx) {
            // Direct swap: e.g. #2 <-> #5
            MerchItem other = featured.get(newIdx);
            target.setDisplayOrder(newIdx + 1);
            other.setDisplayOrder(oldIdx + 1);
        }

        merchItemRepository.saveAll(featured);
        return target;
    }

    @DeleteMapping("/api/admin/merch/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteMerch(@PathVariable Long id) {
        if (!merchItemRepository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Merch item not found");
        }
        merchItemRepository.deleteById(id);
    }
}
