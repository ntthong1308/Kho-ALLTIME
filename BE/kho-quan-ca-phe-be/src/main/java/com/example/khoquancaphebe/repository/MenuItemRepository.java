package com.example.khoquancaphebe.repository;

import com.example.khoquancaphebe.entity.MenuItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface MenuItemRepository extends JpaRepository<MenuItem, Long> {
    Optional<MenuItem> findByCodeIgnoreCase(String code);
    boolean existsByCodeIgnoreCase(String code);
    List<MenuItem> findAllByOrderByCodeAsc();
}
