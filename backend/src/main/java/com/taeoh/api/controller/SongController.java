package com.taeoh.api.controller;

import com.taeoh.api.dto.CatalogDtos.FeaturedToggleRequest;
import com.taeoh.api.dto.CatalogDtos.OrderRequest;
import com.taeoh.api.dto.CatalogDtos.SongRequest;
import com.taeoh.api.entity.Song;
import com.taeoh.api.repository.SongRepository;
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
public class SongController {

    private static final int HIDDEN_ORDER = 9999;

    private final SongRepository songRepository;
    private final CatalogCacheService catalogCacheService;

    public SongController(SongRepository songRepository, CatalogCacheService catalogCacheService) {
        this.songRepository = songRepository;
        this.catalogCacheService = catalogCacheService;
    }

    @GetMapping("/api/songs")
    public List<Song> listSongs(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category
    ) {
        List<Song> results = (q != null && !q.isBlank())
                ? songRepository.searchByKeyword(escapeLike(q.trim()))
                : catalogCacheService.getSongs();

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
    @Transactional
    public Song createSong(@Valid @RequestBody SongRequest request) {
        boolean isFeatured = Boolean.TRUE.equals(request.featured());
        Song song = new Song();
        song.setTitle(request.title().trim());
        song.setArtist(request.artist().trim());
        song.setDuration(request.duration().trim());
        song.setYoutubeId(request.youtubeId().trim());
        song.setCoverUrl(request.coverUrl().trim());
        song.setCategories(request.categories().stream().map(String::trim).filter(s -> !s.isEmpty()).toList());
        String normDate = normalizeReleaseDate(request.releaseDate());
        song.setReleaseDate(normDate);
        Integer derivedYear = yearFromReleaseDate(normDate);
        song.setReleaseYear(derivedYear != null ? derivedYear : (request.releaseYear() != null ? request.releaseYear() : 2026));
        song.setFeatured(isFeatured);

        if (!isFeatured) {
            song.setDisplayOrder(HIDDEN_ORDER);
        } else if (request.displayOrder() != null && request.displayOrder() < HIDDEN_ORDER) {
            song.setDisplayOrder(request.displayOrder());
        } else {
            song.setDisplayOrder((int) songRepository.countByFeaturedTrue() + 1);
        }

        Song saved = songRepository.save(song);
        if (isFeatured) {
            repackFeaturedSongs(
                    request.displayOrder() != null && request.displayOrder() < HIDDEN_ORDER ? saved.getId() : null,
                    request.displayOrder()
            );
        }
        catalogCacheService.invalidateSongs();
        return saved;
    }

    @PutMapping("/api/admin/songs/{id}")
    @Transactional
    public Song updateSong(@PathVariable Long id, @Valid @RequestBody SongRequest request) {
        Song song = songRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Song not found"));

        boolean wasFeatured = song.isFeatured();
        boolean nextFeatured = request.featured() != null ? request.featured() : wasFeatured;

        song.setTitle(request.title().trim());
        song.setArtist(request.artist().trim());
        song.setDuration(request.duration().trim());
        song.setYoutubeId(request.youtubeId().trim());
        song.setCoverUrl(request.coverUrl().trim());
        song.setCategories(request.categories().stream().map(String::trim).filter(s -> !s.isEmpty()).toList());
        if (request.releaseDate() != null) {
            String normDate = normalizeReleaseDate(request.releaseDate());
            song.setReleaseDate(normDate);
            Integer derivedYear = yearFromReleaseDate(normDate);
            if (derivedYear != null) {
                song.setReleaseYear(derivedYear);
            } else if (request.releaseYear() != null) {
                song.setReleaseYear(request.releaseYear());
            }
        } else if (request.releaseYear() != null) {
            song.setReleaseYear(request.releaseYear());
        }
        song.setFeatured(nextFeatured);

        if (!nextFeatured) {
            song.setDisplayOrder(HIDDEN_ORDER);
            Song saved = songRepository.save(song);
            if (wasFeatured) {
                repackFeaturedSongs(null, null);
            }
            catalogCacheService.invalidateSongs();
            return saved;
        }

        if (!wasFeatured && (request.displayOrder() == null || request.displayOrder() >= HIDDEN_ORDER)) {
            song.setDisplayOrder((int) songRepository.countByFeaturedTrue() + 1);
        } else if (request.displayOrder() != null && request.displayOrder() < HIDDEN_ORDER) {
            song.setDisplayOrder(request.displayOrder());
        }

        Song saved = songRepository.save(song);
        repackFeaturedSongs(
                request.displayOrder() != null && request.displayOrder() < HIDDEN_ORDER ? saved.getId() : null,
                request.displayOrder()
        );
        catalogCacheService.invalidateSongs();
        return saved;
    }

    @PatchMapping("/api/admin/songs/{id}/featured")
    @Transactional
    public Song toggleFeatured(@PathVariable Long id, @Valid @RequestBody FeaturedToggleRequest request) {
        List<Song> all = songRepository.findAllByOrderByDisplayOrderAscIdAsc();
        Song target = null;
        List<Song> featured = new ArrayList<>();

        for (Song s : all) {
            if (s.getId().equals(id)) {
                target = s;
            } else if (s.isFeatured()) {
                featured.add(s);
            }
        }
        if (target == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Song not found");
        }

        boolean nextFeatured = Boolean.TRUE.equals(request.featured());
        List<Song> dirty = new ArrayList<>();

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
            Song s = featured.get(i);
            int expectedOrder = i + 1;
            if (!Objects.equals(s.getDisplayOrder(), expectedOrder)) {
                s.setDisplayOrder(expectedOrder);
                if (!dirty.contains(s)) {
                    dirty.add(s);
                }
            }
        }

        if (!dirty.isEmpty()) {
            songRepository.saveAll(dirty);
        }
        catalogCacheService.invalidateSongs();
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

        List<Song> dirty = new ArrayList<>();
        for (int i = 0; i < featured.size(); i++) {
            Song s = featured.get(i);
            if (!Objects.equals(s.getDisplayOrder(), nextOrders[i])) {
                s.setDisplayOrder(nextOrders[i]);
                dirty.add(s);
            }
        }
        if (!dirty.isEmpty()) {
            songRepository.saveAll(dirty);
        }
        catalogCacheService.invalidateSongs();
        return target;
    }

    @DeleteMapping("/api/admin/songs/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteSong(@PathVariable Long id) {
        Song existing = songRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Song not found"));
        boolean wasFeatured = existing.isFeatured();
        songRepository.delete(existing);
        if (wasFeatured) {
            repackFeaturedSongs(null, null);
        }
        catalogCacheService.invalidateSongs();
    }

    private void repackFeaturedSongs(Long pinnedId, Integer requestedPos) {
        List<Song> all = songRepository.findAllByOrderByDisplayOrderAscIdAsc();
        List<Song> featured = new ArrayList<>();
        Song pinned = null;
        for (Song s : all) {
            if (!s.isFeatured()) continue;
            if (pinnedId != null && s.getId().equals(pinnedId)) {
                pinned = s;
            } else {
                featured.add(s);
            }
        }
        if (pinned != null && requestedPos != null) {
            int idx = Math.max(0, Math.min(featured.size(), requestedPos - 1));
            featured.add(idx, pinned);
        }
        List<Song> dirty = new ArrayList<>();
        for (int i = 0; i < featured.size(); i++) {
            Song s = featured.get(i);
            int expected = i + 1;
            if (!Objects.equals(s.getDisplayOrder(), expected)) {
                s.setDisplayOrder(expected);
                dirty.add(s);
            }
        }
        if (!dirty.isEmpty()) {
            songRepository.saveAll(dirty);
        }
    }

    private static String normalizeReleaseDate(String raw) {
        if (raw == null) return null;
        String trimmed = raw.trim();
        if (trimmed.length() == 10 && trimmed.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
            return trimmed;
        }
        return null;
    }

    private static Integer yearFromReleaseDate(String normDate) {
        if (normDate == null || normDate.length() < 4) return null;
        try {
            int y = Integer.parseInt(normDate.substring(0, 4));
            return (y >= 2000 && y <= 2100) ? y : null;
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private static String escapeLike(String raw) {
        return raw.replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }
}
