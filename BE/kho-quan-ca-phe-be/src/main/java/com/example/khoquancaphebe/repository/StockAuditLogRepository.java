package com.example.khoquancaphebe.repository;

import com.example.khoquancaphebe.entity.StockAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface StockAuditLogRepository extends JpaRepository<StockAuditLog, Long> {
    @Query("SELECT l FROM StockAuditLog l JOIN FETCH l.actor ORDER BY l.createdAt DESC, l.id DESC")
    List<StockAuditLog> findAllByOrderByCreatedAtDescIdDesc();
}
