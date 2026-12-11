package com.example.khoquancaphebe.dto.product;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record StockCardEntryDto(
        Long transactionId,
        String transactionCode,
        String type,
        LocalDate txDate,
        String shiftName,
        String branchName,
        String createdByName,
        String note,
        String status,
        BigDecimal quantity,
        BigDecimal stockDelta,
        BigDecimal stockBefore,
        BigDecimal stockAfter,
        Boolean waiveReturn,
        LocalDateTime createdAt
) {
}
