package com.taeoh.api.repository;

import com.taeoh.api.entity.UpcomingEventItem;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface UpcomingEventRepository extends JpaRepository<UpcomingEventItem, Long> {
    List<UpcomingEventItem> findAllByOrderByEventDateAscIdAsc();
}
