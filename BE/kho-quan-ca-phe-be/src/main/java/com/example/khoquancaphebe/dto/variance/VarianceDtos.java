package com.example.khoquancaphebe.dto.variance;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public class VarianceDtos {

    public record SaveSalesLogRequest(
            @NotNull(message = "Vui lòng chọn ngày bán")
            LocalDate salesDate,
            Long shiftId,
            String note,
            @NotNull(message = "Danh sách món bán không được null")
            List<@Valid SalesItemInput> items
    ) {
    }

    public record SalesItemInput(
            @NotNull Long menuItemId,
            @NotNull @Min(value = 0, message = "Số lượng bán không được âm") Integer soldQty
    ) {
    }

    public record SalesLogResponse(
            Long id,
            LocalDate salesDate,
            Long shiftId,
            String shiftName,
            String note,
            List<SalesItemOutput> items
    ) {
    }

    public record SalesItemOutput(
            Long menuItemId,
            String menuItemCode,
            String menuItemName,
            Integer soldQty,
            String unit
    ) {
    }

    public record ReconciliationResponse(
            LocalDate salesDate,
            LocalDate fromDate,
            LocalDate toDate,
            Long shiftId,
            String shiftName,
            List<SalesItemOutput> soldSummary,
            List<ReconciliationRow> rows
    ) {
    }

    public record ReconciliationRow(
            Long productId,
            String productCode,
            String productName,
            String warehouseUnit,
            String baseUnit,
            BigDecimal conversionRate,
            BigDecimal allowableVariance,
            String varianceUnit,
            BigDecimal theoreticalBaseQty,
            BigDecimal theoreticalWarehouseQty,
            BigDecimal actualOutBaseQty,
            BigDecimal actualOutWarehouseQty,
            BigDecimal wasteBaseQty,
            BigDecimal wasteWarehouseQty,
            BigDecimal varianceBaseQty,
            BigDecimal varianceWarehouseQty,
            String evaluation
    ) {
    }

    public record ExcelUnmatchedRow(
            int rowNumber,
            String itemCode,
            String itemName,
            Integer soldQty,
            String unit
    ) {
    }

    public record ExcelImportPreviewResponse(
            String sheetUsed,
            LocalDate detectedFromDate,
            LocalDate detectedToDate,
            int totalRowsRead,
            int totalMatchedQty,
            List<SalesItemOutput> matchedItems,
            List<ExcelUnmatchedRow> unmatchedItems
    ) {
    }
}
