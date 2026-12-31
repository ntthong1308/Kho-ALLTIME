package com.example.khoquancaphebe.controller;

import com.example.khoquancaphebe.dto.loan.LoanSummaryResponse;
import com.example.khoquancaphebe.dto.transaction.CreateTransactionRequest;
import com.example.khoquancaphebe.dto.transaction.TransactionResponse;
import com.example.khoquancaphebe.service.LoanService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/loans")
@RequiredArgsConstructor
public class LoanController {

    private final LoanService loanService;

    @GetMapping("/summary")
    public ResponseEntity<LoanSummaryResponse> getLoanSummary(@RequestParam(required = false) Long branchId) {
        return ResponseEntity.ok(loanService.getLoanSummary(branchId));
    }

    @GetMapping("/recent")
    public ResponseEntity<List<TransactionResponse>> getRecentLoans(
            @RequestParam(required = false) Long branchId,
            @RequestParam(defaultValue = "20") int limit
    ) {
        return ResponseEntity.ok(loanService.listRecentLoans(branchId, limit));
    }

    @PostMapping
    public ResponseEntity<TransactionResponse> createLoanTransaction(
            @Valid @RequestBody CreateTransactionRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(loanService.createLoanTransaction(request));
    }

    @PutMapping("/{id}/items/{itemId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<TransactionResponse> updateLoanItemQuantity(
            @PathVariable Long id,
            @PathVariable Long itemId,
            @RequestBody Map<String, BigDecimal> body
    ) {
        return ResponseEntity.ok(loanService.updateLoanItemQuantity(id, itemId, body.get("quantity")));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteLoanTransaction(@PathVariable Long id) {
        loanService.deleteLoanTransaction(id);
        return ResponseEntity.noContent().build();
    }
}
