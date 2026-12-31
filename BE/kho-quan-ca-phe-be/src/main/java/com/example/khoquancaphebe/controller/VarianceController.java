package com.example.khoquancaphebe.controller;

import com.example.khoquancaphebe.dto.variance.VarianceDtos.*;
import com.example.khoquancaphebe.service.ExcelSalesImportService;
import com.example.khoquancaphebe.service.VarianceService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/variance")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class VarianceController {

    private final VarianceService varianceService;
    private final ExcelSalesImportService excelSalesImportService;

    @GetMapping("/sales")
    public ResponseEntity<SalesLogResponse> getSalesLog(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate salesDate,
            @RequestParam(required = false) Long shiftId
    ) {
        return ResponseEntity.ok(varianceService.getSalesLog(salesDate, shiftId));
    }

    @PutMapping("/sales")
    public ResponseEntity<SalesLogResponse> saveSalesLog(@Valid @RequestBody SaveSalesLogRequest request) {
        return ResponseEntity.ok(varianceService.saveSalesLog(request));
    }

    @DeleteMapping("/sales")
    public ResponseEntity<Void> clearSalesLogs(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate salesDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) Long shiftId
    ) {
        LocalDate start = fromDate != null ? fromDate : (salesDate != null ? salesDate : LocalDate.now());
        LocalDate end = toDate != null ? toDate : start;
        varianceService.clearSalesLogs(start, end, shiftId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/sales/items/{menuItemId}")
    public ResponseEntity<Void> deleteSalesItem(
            @PathVariable Long menuItemId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate salesDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) Long shiftId
    ) {
        LocalDate start = fromDate != null ? fromDate : (salesDate != null ? salesDate : LocalDate.now());
        LocalDate end = toDate != null ? toDate : start;
        varianceService.deleteSalesItem(start, end, shiftId, menuItemId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/reconciliation")
    public ResponseEntity<ReconciliationResponse> getReconciliation(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate salesDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) Long shiftId
    ) {
        LocalDate start = fromDate != null ? fromDate : (salesDate != null ? salesDate : LocalDate.now());
        LocalDate end = toDate != null ? toDate : start;
        return ResponseEntity.ok(varianceService.getReconciliation(start, end, shiftId));
    }

    @PostMapping(value = "/import-excel", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ExcelImportPreviewResponse> previewExcelImport(
            @RequestParam("file") MultipartFile file,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate targetDate
    ) {
        return ResponseEntity.ok(excelSalesImportService.parseAndMatch(file, targetDate));
    }
}
