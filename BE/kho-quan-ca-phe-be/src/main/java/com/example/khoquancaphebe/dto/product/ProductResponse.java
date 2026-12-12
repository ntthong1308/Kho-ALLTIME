package com.example.khoquancaphebe.dto.product;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record ProductResponse(
        Long id,
        String code,
        String name,
        String unit,
        String baseUnit,
        BigDecimal conversionRate,
        BigDecimal allowableVariance,
        String varianceUnit,
        BigDecimal minStock,
        BigDecimal currentStock,
        BigDecimal barStock,
        Boolean isActive,
        BigDecimal totalIn,
        BigDecimal totalOut,
        String stockStatus,
        BigDecimal suggestedOrderQty,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
