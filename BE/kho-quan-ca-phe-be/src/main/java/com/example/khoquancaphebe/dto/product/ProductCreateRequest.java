package com.example.khoquancaphebe.dto.product;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record ProductCreateRequest(
        @NotBlank(message = "Vui lòng nhập mã nguyên liệu")
        @Size(max = 30, message = "Mã tối đa 30 ký tự")
        String code,

        @NotBlank(message = "Vui lòng nhập tên nguyên liệu")
        @Size(max = 150, message = "Tên tối đa 150 ký tự")
        String name,

        @NotBlank(message = "Vui lòng nhập đơn vị xuất/nhập kho")
        @Size(max = 30, message = "Đơn vị kho tối đa 30 ký tự")
        String unit,

        @Size(max = 30, message = "Đơn vị pha chế tối đa 30 ký tự")
        String baseUnit,

        @NotNull(message = "Vui lòng nhập tỷ lệ quy đổi")
        @DecimalMin(value = "0.0001", message = "Tỷ lệ quy đổi phải lớn hơn 0")
        BigDecimal conversionRate,

        @NotNull(message = "Vui lòng nhập ngưỡng hao hụt cho phép")
        @DecimalMin(value = "0.000", message = "Ngưỡng hao hụt không được âm")
        BigDecimal allowableVariance,

        @Size(max = 30, message = "Đơn vị ngưỡng tối đa 30 ký tự")
        String varianceUnit,

        @NotNull(message = "Vui lòng nhập tồn tối thiểu")
        @DecimalMin(value = "0.000", message = "Tồn tối thiểu không được âm")
        BigDecimal minStock,

        @DecimalMin(value = "0.000", message = "Tồn ban đầu không được âm")
        BigDecimal currentStock,

        Boolean isActive
) {
}
