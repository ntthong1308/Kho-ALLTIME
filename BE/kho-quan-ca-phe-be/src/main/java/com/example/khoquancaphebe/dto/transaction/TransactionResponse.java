package com.example.khoquancaphebe.dto.transaction;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record TransactionResponse(
        Long id,
        String code,
        String type,
        LocalDate txDate,
        Long shiftId,
        String shiftName,
        Long branchId,
        String branchName,
        Long createdById,
        String createdByName,
        String note,
        String imageUrl,
        List<String> imageUrls,
        String status,
        LocalDateTime createdAt,
        List<TransactionItemResponse> items
) {
    public record TransactionItemResponse(
            Long id,
            Long productId,
            String productCode,
            String productName,
            String unit,
            BigDecimal quantity,
            BigDecimal stockDelta,
            BigDecimal stockBefore,
            BigDecimal stockAfter,
            Boolean waiveReturn
    ) {
    }
}
