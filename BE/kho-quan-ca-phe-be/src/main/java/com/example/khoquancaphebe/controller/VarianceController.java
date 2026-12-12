package com.example.khoquancaphebe.controller;

import com.example.khoquancaphebe.dto.variance.VarianceDtos.*;
import com.example.khoquancaphebe.service.VarianceService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/variance")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class VarianceController {

    private final VarianceService varianceService;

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

    @DeleteMapping("/sales/items/{menuItemId}")
    public ResponseEntity<Void> deleteSalesItem(
            @PathVariable Long menuItemId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate salesDate,
            @RequestParam(required = false) Long shiftId
    ) {
        varianceService.deleteSalesItem(salesDate, shiftId, menuItemId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/reconciliation")
    public ResponseEntity<ReconciliationResponse> getReconciliation(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate salesDate,
            @RequestParam(required = false) Long shiftId
    ) {
        return ResponseEntity.ok(varianceService.getReconciliation(salesDate, shiftId));
    }
}
