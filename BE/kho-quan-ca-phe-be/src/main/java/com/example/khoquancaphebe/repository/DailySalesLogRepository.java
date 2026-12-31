package com.example.khoquancaphebe.repository;

import com.example.khoquancaphebe.entity.DailySalesLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface DailySalesLogRepository extends JpaRepository<DailySalesLog, Long> {
    Optional<DailySalesLog> findBySalesDateAndShiftId(LocalDate salesDate, Long shiftId);
    Optional<DailySalesLog> findBySalesDateAndShiftIsNull(LocalDate salesDate);

    @Query("""
            SELECT DISTINCT d
            FROM DailySalesLog d
            LEFT JOIN FETCH d.shift
            LEFT JOIN FETCH d.items i
            LEFT JOIN FETCH i.menuItem
            WHERE d.salesDate = :salesDate
              AND (:shiftId IS NULL OR d.shift.id = :shiftId)
            """)
    List<DailySalesLog> findByDateAndOptionalShift(
            @Param("salesDate") LocalDate salesDate,
            @Param("shiftId") Long shiftId
    );

    @Query("""
            SELECT DISTINCT d
            FROM DailySalesLog d
            LEFT JOIN FETCH d.shift
            LEFT JOIN FETCH d.items i
            LEFT JOIN FETCH i.menuItem
            WHERE d.salesDate >= :fromDate
              AND d.salesDate <= :toDate
              AND (:shiftId IS NULL OR d.shift.id = :shiftId)
            """)
    List<DailySalesLog> findByDateRangeAndOptionalShift(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("shiftId") Long shiftId
    );

    @Query("""
            SELECT DISTINCT d
            FROM DailySalesLog d
            LEFT JOIN FETCH d.items i
            LEFT JOIN FETCH i.menuItem
            WHERE d.salesDate <= :toDate
            """)
    List<DailySalesLog> findUpToDate(@Param("toDate") LocalDate toDate);

    boolean existsByCreatedById(Long createdById);
}
