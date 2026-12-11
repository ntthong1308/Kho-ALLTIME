package com.example.khoquancaphebe.repository;

import com.example.khoquancaphebe.entity.Shift;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ShiftRepository extends JpaRepository<Shift, Long> {
    Optional<Shift> findByNameIgnoreCase(String name);
    List<Shift> findAllByOrderByIdAsc();
    List<Shift> findByIsActiveTrueOrderByIdAsc();
}
