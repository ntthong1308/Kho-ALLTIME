package com.example.khoquancaphebe.repository;

import com.example.khoquancaphebe.entity.StockTransaction;
import com.example.khoquancaphebe.entity.TransactionStatus;
import com.example.khoquancaphebe.entity.TransactionType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface StockTransactionRepository extends JpaRepository<StockTransaction, Long> {
    Optional<StockTransaction> findByCode(String code);
    boolean existsByCode(String code);

    @Query("""
            SELECT DISTINCT t
            FROM StockTransaction t
            LEFT JOIN FETCH t.shift
            LEFT JOIN FETCH t.branch
            JOIN FETCH t.createdBy
            LEFT JOIN FETCH t.items i
            LEFT JOIN FETCH i.product
            WHERE (:fromDate IS NULL OR t.txDate >= :fromDate)
              AND (:toDate IS NULL OR t.txDate <= :toDate)
              AND (:type IS NULL OR t.type = :type)
              AND (:shiftId IS NULL OR t.shift.id = :shiftId)
              AND (:branchId IS NULL OR t.branch.id = :branchId)
              AND (:createdById IS NULL OR t.createdBy.id = :createdById)
              AND (:status IS NULL OR t.status = :status)
            ORDER BY t.txDate DESC, t.createdAt DESC, t.id DESC
            """)
    List<StockTransaction> searchTransactions(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("type") TransactionType type,
            @Param("shiftId") Long shiftId,
            @Param("branchId") Long branchId,
            @Param("createdById") Long createdById,
            @Param("status") TransactionStatus status
    );

    @Query("""
            SELECT DISTINCT t
            FROM StockTransaction t
            LEFT JOIN FETCH t.shift
            LEFT JOIN FETCH t.branch
            JOIN FETCH t.createdBy
            LEFT JOIN FETCH t.items i
            LEFT JOIN FETCH i.product
            WHERE t.id = :id
            """)
    Optional<StockTransaction> findByIdWithDetails(@Param("id") Long id);

    boolean existsByCreatedById(Long createdById);
}
