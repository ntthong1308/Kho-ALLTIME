package com.example.khoquancaphebe.dto.loan;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

public record LoanSummaryResponse(
        Long selectedBranchId,
        String selectedBranchName,
        long totalDebtItemsCount,
        List<LoanSummaryItemDto> items
) {
    public record LoanSummaryItemDto(
            Long productId,
            String productCode,
            String productName,
            String unit,
            Map<Long, BigDecimal> borrowedByBranch,
            BigDecimal selectedBranchBorrowed,
            BigDecimal selectedBranchReturned,
            BigDecimal selectedBranchWaived,
            BigDecimal remainingDebt,
            String historyNote
    ) {
    }
}
