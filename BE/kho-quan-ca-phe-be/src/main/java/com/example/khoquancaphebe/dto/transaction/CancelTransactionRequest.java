package com.example.khoquancaphebe.dto.transaction;

import jakarta.validation.constraints.NotBlank;

public record CancelTransactionRequest(
        @NotBlank(message = "Vui lòng nhập lý do hủy phiếu")
        String reason
) {
}
