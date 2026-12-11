package com.example.khoquancaphebe.repository;

import com.example.khoquancaphebe.entity.DailySalesItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DailySalesItemRepository extends JpaRepository<DailySalesItem, Long> {
    List<DailySalesItem> findBySalesLogId(Long salesLogId);
    void deleteByMenuItemId(Long menuItemId);
}
