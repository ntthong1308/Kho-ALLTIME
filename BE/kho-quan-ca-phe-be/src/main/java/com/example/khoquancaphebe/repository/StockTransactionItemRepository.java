package com.example.khoquancaphebe.repository;

import com.example.khoquancaphebe.entity.StockTransactionItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;

public interface StockTransactionItemRepository extends JpaRepository<StockTransactionItem, Long> {
    List<StockTransactionItem> findByTransactionId(Long transactionId);

    interface ProductStockAggregate {
        Long getProductId();
        BigDecimal getTotalIn();
        BigDecimal getTotalOut();
    }

    @Query("""
            SELECT i.product.id AS productId,
                   COALESCE(SUM(CASE WHEN t.type = com.example.khoquancaphebe.entity.TransactionType.STOCK_IN THEN i.quantity ELSE 0 END), 0) AS totalIn,
                   COALESCE(SUM(CASE WHEN t.type IN (
                       com.example.khoquancaphebe.entity.TransactionType.STOCK_OUT,
                       com.example.khoquancaphebe.entity.TransactionType.WASTE_OUT
                   ) THEN i.quantity ELSE 0 END), 0) AS totalOut
            FROM StockTransactionItem i
            JOIN i.transaction t
            WHERE t.status = com.example.khoquancaphebe.entity.TransactionStatus.POSTED
            GROUP BY i.product.id
            """)
    List<ProductStockAggregate> summarizePostedStockMovements();

    @Query("""
            SELECT i
            FROM StockTransactionItem i
            JOIN FETCH i.transaction t
            LEFT JOIN FETCH t.shift
            LEFT JOIN FETCH t.branch
            JOIN FETCH t.createdBy
            WHERE i.product.id = :productId
            ORDER BY t.txDate DESC, t.createdAt DESC, i.id DESC
            """)
    List<StockTransactionItem> findStockCardByProductId(@Param("productId") Long productId);
}
