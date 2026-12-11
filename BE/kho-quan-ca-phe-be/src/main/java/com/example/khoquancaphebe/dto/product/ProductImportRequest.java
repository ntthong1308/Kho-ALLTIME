package com.example.khoquancaphebe.dto.product;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;

import java.math.BigDecimal;
import java.util.List;

public record ProductImportRequest(
        @NotEmpty(message = "Danh sách import không được trống")
        List<@Valid ProductImportRow> rows
) {
    public record ProductImportRow(
            String code,
            String name,
            String unit,
            String baseUnit,
            BigDecimal conversionRate,
            BigDecimal allowableVariance,
            String varianceUnit,
            BigDecimal minStock,
            BigDecimal currentStock,
            Boolean isActive
    ) {
    }
}
