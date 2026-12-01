package com.taeoh.api.repository;

import com.taeoh.api.entity.MerchItem;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MerchItemRepository extends JpaRepository<MerchItem, Long> {
    List<MerchItem> findAllByOrderByDisplayOrderAscIdAsc();
    long countByFeaturedTrue();
}
