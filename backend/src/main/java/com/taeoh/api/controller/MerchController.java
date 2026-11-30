package com.taeoh.api.controller;

import com.taeoh.api.dto.CatalogDtos.FeaturedToggleRequest;
import com.taeoh.api.dto.CatalogDtos.MerchRequest;
import com.taeoh.api.dto.CatalogDtos.OrderRequest;
import com.taeoh.api.entity.MerchItem;
import com.taeoh.api.repository.MerchItemRepository;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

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
    public MerchItem toggleFeatured(@PathVariable Long id, @RequestBody FeaturedToggleRequest request) {
        MerchItem item = merchItemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Merch item not found"));
        item.setFeatured(request.featured());
        return merchItemRepository.save(item);
    }

    @PatchMapping("/api/admin/merch/{id}/order")
    public MerchItem updateOrder(@PathVariable Long id, @Valid @RequestBody OrderRequest request) {
        MerchItem item = merchItemRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Merch item not found"));
        item.setDisplayOrder(request.displayOrder());
        return merchItemRepository.save(item);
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
