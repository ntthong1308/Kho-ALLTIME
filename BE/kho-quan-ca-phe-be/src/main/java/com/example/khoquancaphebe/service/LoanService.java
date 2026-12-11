package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.config.ApiException;
import com.example.khoquancaphebe.dto.loan.LoanSummaryResponse;
import com.example.khoquancaphebe.dto.transaction.CreateTransactionRequest;
import com.example.khoquancaphebe.dto.transaction.TransactionResponse;
import com.example.khoquancaphebe.entity.*;
import com.example.khoquancaphebe.repository.BranchRepository;
import com.example.khoquancaphebe.repository.StockTransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@RequiredArgsConstructor
public class LoanService {

    private static final DateTimeFormatter SHORT_DATE = DateTimeFormatter.ofPattern("dd/MM");

    private final StockTransactionRepository transactionRepository;
    private final BranchRepository branchRepository;
    private final StockTransactionService transactionService;

    @Transactional(readOnly = true)
    public LoanSummaryResponse getLoanSummary(Long branchId) {
        List<Branch> branches = branchRepository.findByIsActiveTrueOrderByIdAsc();
        if (branches.isEmpty()) {
            return new LoanSummaryResponse(null, null, 0, List.of());
        }

        Branch selectedBranch = branchId == null
                ? branches.get(0)
                : branches.stream()
                        .filter(b -> b.getId().equals(branchId))
                        .findFirst()
                        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy chi nhánh."));

        List<StockTransaction> loanOutTxs = transactionRepository.searchTransactions(
                null, null, TransactionType.LOAN_OUT, null, null, null, TransactionStatus.POSTED
        );
        List<StockTransaction> loanReturnTxs = transactionRepository.searchTransactions(
                null, null, TransactionType.LOAN_RETURN, null, selectedBranch.getId(), null, TransactionStatus.POSTED
        );

        Map<Long, ProductAccumulator> accumulators = new LinkedHashMap<>();

        for (StockTransaction tx : loanOutTxs) {
            if (tx.getBranch() == null) continue;
            Long bId = tx.getBranch().getId();
            for (StockTransactionItem item : tx.getItems()) {
                Product p = item.getProduct();
                ProductAccumulator acc = accumulators.computeIfAbsent(p.getId(), id -> new ProductAccumulator(p));
                acc.borrowedByBranch.merge(bId, item.getQuantity(), BigDecimal::add);
                if (bId.equals(selectedBranch.getId())) {
                    acc.selectedBorrowed = acc.selectedBorrowed.add(item.getQuantity());
                    acc.historyEntries.add(tx.getTxDate().format(SHORT_DATE) + ": mượn " + fmt(item.getQuantity()));
                }
            }
        }

        for (StockTransaction tx : loanReturnTxs) {
            for (StockTransactionItem item : tx.getItems()) {
                Product p = item.getProduct();
                ProductAccumulator acc = accumulators.computeIfAbsent(p.getId(), id -> new ProductAccumulator(p));
                acc.selectedReturned = acc.selectedReturned.add(item.getQuantity());
                if (Boolean.TRUE.equals(item.getWaiveReturn())) {
                    acc.selectedWaived = acc.selectedWaived.add(item.getQuantity());
                    acc.historyEntries.add(tx.getTxDate().format(SHORT_DATE) + ": miễn trả " + fmt(item.getQuantity()));
                } else {
                    acc.historyEntries.add(tx.getTxDate().format(SHORT_DATE) + ": trả " + fmt(item.getQuantity()));
                }
            }
        }

        List<LoanSummaryResponse.LoanSummaryItemDto> items = accumulators.values().stream()
                .map(acc -> {
                    BigDecimal debt = acc.selectedBorrowed.subtract(acc.selectedReturned).max(BigDecimal.ZERO);
                    String history = acc.historyEntries.stream().limit(3).reduce((a, b) -> a + ", " + b).orElse("-");
                    return new LoanSummaryResponse.LoanSummaryItemDto(
                            acc.product.getId(),
                            acc.product.getCode(),
                            acc.product.getName(),
                            acc.product.getUnit(),
                            acc.borrowedByBranch,
                            acc.selectedBorrowed,
                            acc.selectedReturned,
                            acc.selectedWaived,
                            debt,
                            history
                    );
                })
                .filter(dto -> dto.selectedBranchBorrowed().compareTo(BigDecimal.ZERO) > 0
                        || dto.selectedBranchReturned().compareTo(BigDecimal.ZERO) > 0
                        || dto.borrowedByBranch().values().stream().anyMatch(v -> v.compareTo(BigDecimal.ZERO) > 0))
                .sorted(Comparator
                        .comparing((LoanSummaryResponse.LoanSummaryItemDto d) -> d.remainingDebt().compareTo(BigDecimal.ZERO) > 0 ? 0 : 1)
                        .thenComparing(LoanSummaryResponse.LoanSummaryItemDto::productCode))
                .toList();

        long debtCount = items.stream()
                .filter(d -> d.remainingDebt().compareTo(BigDecimal.ZERO) > 0)
                .count();

        return new LoanSummaryResponse(selectedBranch.getId(), selectedBranch.getName(), debtCount, items);
    }

    @Transactional
    public TransactionResponse createLoanTransaction(CreateTransactionRequest request) {
        if (request.type() != TransactionType.LOAN_OUT && request.type() != TransactionType.LOAN_RETURN) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Loại phiếu phải là LOAN_OUT hoặc LOAN_RETURN.");
        }
        if (request.branchId() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng chọn chi nhánh.");
        }

        if (request.type() == TransactionType.LOAN_RETURN) {
            LoanSummaryResponse summary = getLoanSummary(request.branchId());
            Map<Long, BigDecimal> debtMap = new HashMap<>();
            for (LoanSummaryResponse.LoanSummaryItemDto item : summary.items()) {
                debtMap.put(item.productId(), item.remainingDebt());
            }
            for (CreateTransactionRequest.TransactionItemRequest reqItem : request.items()) {
                BigDecimal debt = debtMap.getOrDefault(reqItem.productId(), BigDecimal.ZERO);
                if (reqItem.quantity().compareTo(debt) > 0) {
                    throw new ApiException(
                            HttpStatus.BAD_REQUEST,
                            "Số lượng trả/miễn trả vượt quá số nợ hiện tại của chi nhánh (" + fmt(debt) + ")."
                    );
                }
            }
        }

        return transactionService.createTransaction(request);
    }

    private String fmt(BigDecimal v) {
        return v == null ? "0" : v.stripTrailingZeros().toPlainString();
    }

    private static class ProductAccumulator {
        final Product product;
        final Map<Long, BigDecimal> borrowedByBranch = new LinkedHashMap<>();
        BigDecimal selectedBorrowed = BigDecimal.ZERO;
        BigDecimal selectedReturned = BigDecimal.ZERO;
        BigDecimal selectedWaived = BigDecimal.ZERO;
        final List<String> historyEntries = new ArrayList<>();

        ProductAccumulator(Product product) {
            this.product = product;
        }
    }
}
