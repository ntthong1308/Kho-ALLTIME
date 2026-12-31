package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.config.ApiException;
import com.example.khoquancaphebe.dto.loan.LoanSummaryResponse;
import com.example.khoquancaphebe.dto.transaction.CreateTransactionRequest;
import com.example.khoquancaphebe.dto.transaction.TransactionResponse;
import com.example.khoquancaphebe.entity.*;
import com.example.khoquancaphebe.repository.BranchRepository;
import com.example.khoquancaphebe.repository.ProductRepository;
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
    private final ProductRepository productRepository;
    private final StockTransactionService transactionService;
    private final AuthService authService;
    private final AuditLogService auditLogService;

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

    @Transactional(readOnly = true)
    public List<TransactionResponse> listRecentLoans(Long branchId, int limit) {
        int safeLimit = Math.max(1, Math.min(limit, 100));
        return transactionRepository.searchTransactions(
                        null, null, null, null, branchId, null, null
                ).stream()
                .filter(tx -> tx.getType() == TransactionType.LOAN_OUT || tx.getType() == TransactionType.LOAN_RETURN)
                .limit(safeLimit)
                .map(transactionService::toResponse)
                .toList();
    }

    @Transactional
    public TransactionResponse updateLoanItemQuantity(Long transactionId, Long itemId, BigDecimal newQuantity) {
        if (newQuantity == null || newQuantity.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Số lượng phải lớn hơn 0.");
        }

        StockTransaction tx = transactionRepository.findByIdWithDetails(transactionId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy phiếu mượn/trả."));

        if (tx.getType() != TransactionType.LOAN_OUT && tx.getType() != TransactionType.LOAN_RETURN) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Chỉ hỗ trợ sửa số lượng cho phiếu Mượn/Trả.");
        }
        if (tx.getStatus() != TransactionStatus.POSTED) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Không thể sửa phiếu đã hủy.");
        }

        StockTransactionItem targetItem = tx.getItems().stream()
                .filter(i -> i.getId().equals(itemId))
                .findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy dòng nguyên liệu trong phiếu."));

        Product product = targetItem.getProduct();
        BigDecimal oldQty = targetItem.getQuantity();
        BigDecimal oldDelta = targetItem.getStockDelta();

        if (tx.getType() == TransactionType.LOAN_RETURN && tx.getBranch() != null) {
            LoanSummaryResponse summary = getLoanSummary(tx.getBranch().getId());
            BigDecimal currentDebt = summary.items().stream()
                    .filter(i -> i.productId().equals(product.getId()))
                    .map(LoanSummaryResponse.LoanSummaryItemDto::remainingDebt)
                    .findFirst()
                    .orElse(BigDecimal.ZERO);
            BigDecimal maxAllowedReturn = currentDebt.add(oldQty);
            if (newQuantity.compareTo(maxAllowedReturn) > 0) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        "Số lượng trả vượt quá tổng số nợ có thể trả (" + fmt(maxAllowedReturn) + ")."
                );
            }
        }

        boolean isDefaultBranch = StockTransactionService.isDefaultBranch(tx.getBranch());
        boolean waiveReturn = tx.getType() == TransactionType.LOAN_RETURN && Boolean.TRUE.equals(targetItem.getWaiveReturn());
        BigDecimal newDelta;
        if (tx.getType() == TransactionType.LOAN_OUT) {
            newDelta = isDefaultBranch ? newQuantity : newQuantity.negate();
        } else {
            newDelta = waiveReturn
                    ? BigDecimal.ZERO
                    : (isDefaultBranch ? newQuantity.negate() : newQuantity);
        }

        BigDecimal stockAdjustment = newDelta.subtract(oldDelta);
        BigDecimal currentStock = product.getCurrentStock() != null ? product.getCurrentStock() : BigDecimal.ZERO;
        BigDecimal updatedStock = currentStock.add(stockAdjustment);
        if (updatedStock.compareTo(BigDecimal.ZERO) < 0) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    String.format("Không thể sửa vì tồn kho [%s] %s sẽ bị âm.", product.getCode(), product.getName())
            );
        }

        product.setCurrentStock(updatedStock);
        productRepository.save(product);

        targetItem.setQuantity(newQuantity);
        targetItem.setStockDelta(newDelta);
        targetItem.setStockAfter(targetItem.getStockBefore().add(newDelta));
        StockTransaction saved = transactionRepository.save(tx);

        auditLogService.log(
                AuditEntityType.TRANSACTION,
                String.valueOf(saved.getId()),
                AuditAction.UPDATE,
                authService.getCurrentUserEntity(),
                Map.of("productCode", product.getCode(), "quantity", oldQty),
                Map.of("productCode", product.getCode(), "quantity", newQuantity),
                "Sửa số lượng phiếu " + saved.getCode() + " [" + product.getCode() + "]: " + fmt(oldQty) + " -> " + fmt(newQuantity)
        );

        return transactionService.toResponse(saved);
    }

    @Transactional
    public void deleteLoanTransaction(Long transactionId) {
        StockTransaction tx = transactionRepository.findByIdWithDetails(transactionId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy phiếu mượn/trả."));
        if (tx.getType() != TransactionType.LOAN_OUT && tx.getType() != TransactionType.LOAN_RETURN) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Chỉ hỗ trợ xóa phiếu Mượn/Trả tại màn hình này.");
        }
        transactionService.deleteTransaction(transactionId);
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
