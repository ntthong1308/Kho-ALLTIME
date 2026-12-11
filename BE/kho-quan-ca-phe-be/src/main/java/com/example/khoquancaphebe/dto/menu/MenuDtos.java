package com.example.khoquancaphebe.dto.menu;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.List;

public class MenuDtos {

    public record MenuItemResponse(
            Long id,
            String code,
            String name,
            String category,
            Boolean isActive,
            List<RecipeLineResponse> recipes
    ) {
    }

    public record RecipeLineResponse(
            Long id,
            Long productId,
            String productCode,
            String productName,
            String warehouseUnit,
            String baseUnit,
            BigDecimal conversionRate,
            BigDecimal quantityPerUnit,
            String recipeUnit,
            String note
    ) {
    }

    public record CreateMenuItemRequest(
            @Size(max = 30, message = "Mã món tối đa 30 ký tự")
            String code,
            @NotBlank(message = "Vui lòng nhập tên món")
            @Size(max = 150, message = "Tên món tối đa 150 ký tự")
            String name,
            @Size(max = 60, message = "Danh mục tối đa 60 ký tự")
            String category
    ) {
    }

    public record UpdateMenuItemRequest(
            @NotBlank(message = "Vui lòng nhập tên món")
            @Size(max = 150, message = "Tên món tối đa 150 ký tự")
            String name,
            @Size(max = 60, message = "Danh mục tối đa 60 ký tự")
            String category
    ) {
    }

    public record SaveRecipesRequest(
            @NotNull(message = "Danh sách nguyên liệu không được null")
            List<@Valid RecipeLineRequest> items
    ) {
    }

    public record RecipeLineRequest(
            @NotNull(message = "Thiếu nguyên liệu")
            Long productId,

            @NotNull(message = "Vui lòng nhập định mức / 1 món")
            @DecimalMin(value = "0.001", message = "Định mức phải lớn hơn 0")
            BigDecimal quantityPerUnit,

            @NotBlank(message = "Vui lòng nhập đơn vị công thức")
            @Size(max = 30)
            String recipeUnit,

            @NotNull(message = "Vui lòng nhập tỷ lệ quy đổi kho")
            @DecimalMin(value = "0.0001", message = "Tỷ lệ quy đổi phải lớn hơn 0")
            BigDecimal conversionRate,

            @Size(max = 255)
            String note
    ) {
    }
}
