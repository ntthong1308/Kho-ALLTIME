package com.example.khoquancaphebe.dto.product;

import java.math.BigDecimal;

public record BarStockMonthlyResponse(
        Long id,
        String code,
        String name,
        String unit,
        String baseUnit,
        BigDecimal conversionRate,
        BigDecimal currentStock,
        BigDecimal barStock,
        BigDecimal monthlyInFromMain,
        BigDecimal prevMonthInFromMain,
        BigDecimal cumulativeUpToMonthEnd,
        BigDecimal monthlyWaste,
        BigDecimal openingBarStock,
        BigDecimal monthlySoldConsumed,
        BigDecimal closingBarStock
) {
}
