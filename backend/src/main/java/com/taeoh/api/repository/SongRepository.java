package com.taeoh.api.repository;

import com.taeoh.api.entity.Song;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface SongRepository extends JpaRepository<Song, Long> {

    List<Song> findAllByOrderByDisplayOrderAscIdAsc();

    long countByFeaturedTrue();

    @Query("""
        SELECT s FROM Song s
        WHERE LOWER(s.title) LIKE LOWER(CONCAT('%', :q, '%')) ESCAPE '\\'
           OR LOWER(s.artist) LIKE LOWER(CONCAT('%', :q, '%')) ESCAPE '\\'
        ORDER BY s.displayOrder ASC, s.id ASC
    """)
    List<Song> searchByKeyword(@Param("q") String keyword);
}
