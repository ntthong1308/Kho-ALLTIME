package com.example.khoquancaphebe.controller;

import com.example.khoquancaphebe.dto.product.*;
import com.example.khoquancaphebe.service.ProductService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/products")
@RequiredArgsConstructor
public class ProductController {

    private final ProductService productService;
    private final com.example.khoquancaphebe.service.DiscordAlertService discordAlertService;

    @GetMapping
    public ResponseEntity<List<ProductResponse>> listProducts(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Boolean activeOnly
    ) {
        return ResponseEntity.ok(productService.listProducts(search, status, activeOnly));
    }

    @GetMapping("/bar-stock-monthly")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<BarStockMonthlyResponse>> getBarStockMonthly(
            @RequestParam(required = false) String month
    ) {
        java.time.YearMonth target = (month != null && !month.isBlank())
                ? java.time.YearMonth.parse(month.trim())
                : java.time.YearMonth.now();
        return ResponseEntity.ok(productService.getBarStockMonthly(target));
    }

    @GetMapping("/order-suggestions")
    public ResponseEntity<List<ProductResponse>> getOrderSuggestions() {
        return ResponseEntity.ok(productService.getOrderSuggestions());
    }

    @GetMapping("/{id}/stock-card")
    public ResponseEntity<List<StockCardEntryDto>> getProductStockCard(@PathVariable Long id) {
        return ResponseEntity.ok(productService.getProductStockCard(id));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProductResponse> createProduct(@Valid @RequestBody ProductCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(productService.createProduct(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProductResponse> updateProduct(
            @PathVariable Long id,
            @Valid @RequestBody ProductUpdateRequest request
    ) {
        return ResponseEntity.ok(productService.updateProduct(id, request));
    }

    @PatchMapping("/{id}/toggle-active")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProductResponse> toggleActive(@PathVariable Long id) {
        return ResponseEntity.ok(productService.toggleActive(id));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteProduct(@PathVariable Long id) {
        productService.deleteProduct(id);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{id}/bar-stock")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProductResponse> updateBarStock(
            @PathVariable Long id,
            @RequestBody java.util.Map<String, java.math.BigDecimal> body
    ) {
        return ResponseEntity.ok(productService.updateBarStock(id, body.get("barStock")));
    }

    @PostMapping("/import")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProductImportResult> importProducts(@Valid @RequestBody ProductImportRequest request) {
        return ResponseEntity.ok(productService.importProducts(request));
    }

    @PostMapping("/discord-alert")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<java.util.Map<String, String>> triggerDiscordAlert() {
        String msg = discordAlertService.sendSummaryReport(true);
        return ResponseEntity.ok(java.util.Map.of("message", msg));
    }
}
