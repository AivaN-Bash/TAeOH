package com.taeoh.api.controller;

import com.taeoh.api.dto.CatalogDtos.FeaturedToggleRequest;
import com.taeoh.api.dto.CatalogDtos.OrderRequest;
import com.taeoh.api.dto.CatalogDtos.SongRequest;
import com.taeoh.api.entity.Song;
import com.taeoh.api.repository.SongRepository;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;

@RestController
public class SongController {

    private final SongRepository songRepository;

    public SongController(SongRepository songRepository) {
        this.songRepository = songRepository;
    }

    @GetMapping("/api/songs")
    public List<Song> listSongs(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category
    ) {
        List<Song> results = (q != null && !q.isBlank())
                ? songRepository.searchByKeyword(q.trim())
                : songRepository.findAllByOrderByDisplayOrderAscIdAsc();

        if (category != null && !category.isBlank() && !category.equalsIgnoreCase("all")) {
            String target = category.trim().toLowerCase();
            return results.stream()
                    .filter(s -> s.getCategories() != null &&
                            s.getCategories().stream().anyMatch(c -> c.equalsIgnoreCase(target)))
                    .toList();
        }
        return results;
    }

    @PostMapping("/api/admin/songs")
    @ResponseStatus(HttpStatus.CREATED)
    public Song createSong(@Valid @RequestBody SongRequest request) {
        Song song = new Song();
        song.setTitle(request.title());
        song.setArtist(request.artist());
        song.setDuration(request.duration());
        song.setYoutubeId(request.youtubeId());
        song.setCoverUrl(request.coverUrl());
        song.setCategories(request.categories());
        song.setReleaseYear(request.releaseYear() != null ? request.releaseYear() : 2024);
        song.setFeatured(Boolean.TRUE.equals(request.featured()));
        song.setDisplayOrder(request.displayOrder() != null ? request.displayOrder() : (int) songRepository.count() + 1);
        return songRepository.save(song);
    }

    @PutMapping("/api/admin/songs/{id}")
    public Song updateSong(@PathVariable Long id, @Valid @RequestBody SongRequest request) {
        Song song = songRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Song not found"));
        song.setTitle(request.title());
        song.setArtist(request.artist());
        song.setDuration(request.duration());
        song.setYoutubeId(request.youtubeId());
        song.setCoverUrl(request.coverUrl());
        song.setCategories(request.categories());
        if (request.releaseYear() != null) song.setReleaseYear(request.releaseYear());
        if (request.featured() != null) song.setFeatured(request.featured());
        if (request.displayOrder() != null) song.setDisplayOrder(request.displayOrder());
        return songRepository.save(song);
    }

    @PatchMapping("/api/admin/songs/{id}/featured")
    @Transactional
    public Song toggleFeatured(@PathVariable Long id, @RequestBody FeaturedToggleRequest request) {
        Song target = songRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Song not found"));
        boolean nextFeatured = request.featured();
        target.setFeatured(nextFeatured);

        List<Song> all = songRepository.findAllByOrderByDisplayOrderAscIdAsc();
        List<Song> featured = new ArrayList<>();
        for (Song s : all) {
            if (s.getId().equals(id)) {
                s.setFeatured(nextFeatured);
            }
            if (s.isFeatured() && !s.getId().equals(id)) {
                featured.add(s);
            }
        }
        if (nextFeatured) {
            featured.add(target);
        } else {
            target.setDisplayOrder(9999);
            songRepository.save(target);
        }

        for (int i = 0; i < featured.size(); i++) {
            featured.get(i).setDisplayOrder(i + 1);
        }
        songRepository.saveAll(featured);
        return target;
    }

    @PatchMapping("/api/admin/songs/{id}/order")
    @Transactional
    public Song updateOrder(@PathVariable Long id, @Valid @RequestBody OrderRequest request) {
        List<Song> all = songRepository.findAllByOrderByDisplayOrderAscIdAsc();
        List<Song> featured = new ArrayList<>();
        Song target = null;
        for (Song s : all) {
            if (s.getId().equals(id)) {
                target = s;
            }
            if (s.isFeatured()) {
                featured.add(s);
            }
        }
        if (target == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Song not found");
        }
        if (!target.isFeatured() || featured.size() <= 1) {
            return target;
        }

        // Normalize featured items to clean 1..N first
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
            Song other = featured.get(newIdx);
            target.setDisplayOrder(newIdx + 1);
            other.setDisplayOrder(oldIdx + 1);
        }

        songRepository.saveAll(featured);
        return target;
    }

    @DeleteMapping("/api/admin/songs/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteSong(@PathVariable Long id) {
        if (!songRepository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Song not found");
        }
        songRepository.deleteById(id);
    }
}
