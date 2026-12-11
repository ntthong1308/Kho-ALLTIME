package com.example.khoquancaphebe.controller;

import com.example.khoquancaphebe.dto.loan.LoanSummaryResponse;
import com.example.khoquancaphebe.dto.transaction.CreateTransactionRequest;
import com.example.khoquancaphebe.dto.transaction.TransactionResponse;
import com.example.khoquancaphebe.service.LoanService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/loans")
@RequiredArgsConstructor
public class LoanController {

    private final LoanService loanService;

    @GetMapping("/summary")
    public ResponseEntity<LoanSummaryResponse> getLoanSummary(@RequestParam(required = false) Long branchId) {
        return ResponseEntity.ok(loanService.getLoanSummary(branchId));
    }

    @PostMapping
    public ResponseEntity<TransactionResponse> createLoanTransaction(
            @Valid @RequestBody CreateTransactionRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(loanService.createLoanTransaction(request));
    }
}
