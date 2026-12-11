package com.example.khoquancaphebe.dto.transaction;

import com.example.khoquancaphebe.entity.TransactionType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record CreateTransactionRequest(
        @NotNull(message = "Vui lòng chọn loại phiếu")
        TransactionType type,

        @NotNull(message = "Vui lòng chọn ngày phiếu")
        LocalDate txDate,

        Long shiftId,
        Long branchId,
        Long staffUserId,
        String staffName,
        String note,
        String imageUrl,
        List<String> imageUrls,

        @NotEmpty(message = "Phiếu phải có ít nhất 1 nguyên liệu")
        List<@Valid TransactionItemRequest> items
) {
    public record TransactionItemRequest(
            @NotNull(message = "Vui lòng chọn nguyên liệu")
            Long productId,

            @NotNull(message = "Vui lòng nhập số lượng")
            @DecimalMin(value = "0.000", message = "Số lượng không được âm")
            BigDecimal quantity,

            Boolean waiveReturn
    ) {
    }
}
