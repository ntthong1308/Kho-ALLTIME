package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.config.ApiException;
import com.example.khoquancaphebe.dto.variance.VarianceDtos.*;
import com.example.khoquancaphebe.entity.*;
import com.example.khoquancaphebe.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;

@Service
@RequiredArgsConstructor
public class VarianceService {

    private final DailySalesLogRepository salesLogRepository;
    private final MenuItemRepository menuItemRepository;
    private final ShiftRepository shiftRepository;
    private final ProductRepository productRepository;
    private final StockTransactionRepository transactionRepository;
    private final AuthService authService;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public SalesLogResponse getSalesLog(LocalDate salesDate, Long shiftId) {
        Optional<DailySalesLog> logOpt = shiftId != null
                ? salesLogRepository.findBySalesDateAndShiftId(salesDate, shiftId)
                : salesLogRepository.findBySalesDateAndShiftIsNull(salesDate);

        if (logOpt.isEmpty()) {
            return new SalesLogResponse(null, salesDate, shiftId, null, null, List.of());
        }

        DailySalesLog log = logOpt.get();
        List<SalesItemOutput> items = log.getItems().stream()
                .map(i -> new SalesItemOutput(
                        i.getMenuItem().getId(),
                        i.getMenuItem().getCode(),
                        i.getMenuItem().getName(),
                        i.getSoldQty(),
                        inferSalesUnit(i.getMenuItem())
                ))
                .toList();

        return new SalesLogResponse(
                log.getId(),
                log.getSalesDate(),
                log.getShift() != null ? log.getShift().getId() : null,
                log.getShift() != null ? log.getShift().getName() : null,
                log.getNote(),
                items
        );
    }

    @Transactional
    public SalesLogResponse saveSalesLog(SaveSalesLogRequest req) {
        User actor = authService.getCurrentUserEntity();
        final Shift resolvedShift = req.shiftId() != null
                ? shiftRepository.findById(req.shiftId())
                        .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Ca làm việc không tồn tại."))
                : null;

        Optional<DailySalesLog> existingOpt = req.shiftId() != null
                ? salesLogRepository.findBySalesDateAndShiftId(req.salesDate(), req.shiftId())
                : salesLogRepository.findBySalesDateAndShiftIsNull(req.salesDate());

        boolean isUpdate = existingOpt.isPresent();
        DailySalesLog log = existingOpt.orElseGet(() -> DailySalesLog.builder()
                .salesDate(req.salesDate())
                .shift(resolvedShift)
                .createdBy(actor)
                .build());

        Map<Long, BigDecimal> oldConsumedWarehouse = computeConsumedWarehouseByProduct(log.getItems());

        log.setNote(req.note() != null && !req.note().isBlank() ? req.note().trim() : null);
        log.getItems().clear();
        if (isUpdate) {
            salesLogRepository.flush();
        }

        for (SalesItemInput input : req.items()) {
            if (input.soldQty() <= 0) continue;
            MenuItem menuItem = menuItemRepository.findById(input.menuItemId())
                    .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Món bán không tồn tại."));
            log.getItems().add(DailySalesItem.builder()
                    .salesLog(log)
                    .menuItem(menuItem)
                    .soldQty(input.soldQty())
                    .build());
        }

        DailySalesLog saved = salesLogRepository.save(log);
        Map<Long, BigDecimal> newConsumedWarehouse = computeConsumedWarehouseByProduct(saved.getItems());
        applyBarStockDelta(oldConsumedWarehouse, newConsumedWarehouse);

        auditLogService.log(
                AuditEntityType.SALES_LOG,
                String.valueOf(saved.getId()),
                isUpdate ? AuditAction.UPDATE : AuditAction.CREATE,
                actor,
                null,
                Map.of("salesDate", saved.getSalesDate().toString(), "itemCount", saved.getItems().size()),
                "Lưu sản lượng bán ngày " + saved.getSalesDate()
        );

        return getSalesLog(saved.getSalesDate(), saved.getShift() != null ? saved.getShift().getId() : null);
    }

    @Transactional
    public void deleteSalesItem(LocalDate fromDate, LocalDate toDate, Long shiftId, Long menuItemId) {
        List<DailySalesLog> logs = salesLogRepository.findByDateRangeAndOptionalShift(fromDate, toDate, shiftId);
        Map<Long, BigDecimal> restoredByProduct = new HashMap<>();
        for (DailySalesLog log : logs) {
            List<DailySalesItem> toRemove = log.getItems().stream()
                    .filter(i -> i.getMenuItem().getId().equals(menuItemId))
                    .toList();
            if (!toRemove.isEmpty()) {
                Map<Long, BigDecimal> removedMap = computeConsumedWarehouseByProduct(toRemove);
                removedMap.forEach((pid, qty) -> restoredByProduct.merge(pid, qty, BigDecimal::add));
                log.getItems().removeAll(toRemove);
                salesLogRepository.save(log);
            }
        }
        applyBarStockDelta(restoredByProduct, Map.of());
    }

    @Transactional
    public void clearSalesLogs(LocalDate fromDate, LocalDate toDate, Long shiftId) {
        List<DailySalesLog> logs = salesLogRepository.findByDateRangeAndOptionalShift(fromDate, toDate, shiftId);
        if (logs.isEmpty()) {
            return;
        }
        salesLogRepository.deleteAll(logs);

        auditLogService.log(
                AuditEntityType.SALES_LOG,
                fromDate + "_" + toDate,
                AuditAction.CANCEL,
                authService.getCurrentUserEntity(),
                null,
                Map.of("fromDate", fromDate.toString(), "toDate", toDate.toString(), "clearedLogs", logs.size()),
                "Làm mới dữ liệu sản lượng bán từ " + fromDate + " đến " + toDate
        );
    }

    private Map<Long, BigDecimal> computeConsumedWarehouseByProduct(List<DailySalesItem> items) {
        Map<Long, BigDecimal> map = new HashMap<>();
        if (items == null) return map;
        for (DailySalesItem item : items) {
            if (item.getSoldQty() == null || item.getSoldQty() <= 0 || item.getMenuItem() == null) continue;
            for (MenuItemRecipe recipe : item.getMenuItem().getRecipes()) {
                Product p = recipe.getProduct();
                BigDecimal rate = p.getConversionRate() != null && p.getConversionRate().compareTo(BigDecimal.ZERO) > 0
                        ? p.getConversionRate()
                        : BigDecimal.ONE;
                BigDecimal consumedWarehouse = recipe.getQuantityPerUnit()
                        .multiply(BigDecimal.valueOf(item.getSoldQty()))
                        .divide(rate, 4, RoundingMode.HALF_UP);
                map.merge(p.getId(), consumedWarehouse, BigDecimal::add);
            }
        }
        return map;
    }

    private void applyBarStockDelta(Map<Long, BigDecimal> oldConsumed, Map<Long, BigDecimal> newConsumed) {
        Set<Long> productIds = new TreeSet<>();
        productIds.addAll(oldConsumed.keySet());
        productIds.addAll(newConsumed.keySet());
        for (Long pid : productIds) {
            BigDecimal oldQty = oldConsumed.getOrDefault(pid, BigDecimal.ZERO);
            BigDecimal newQty = newConsumed.getOrDefault(pid, BigDecimal.ZERO);
            BigDecimal delta = oldQty.subtract(newQty);
            if (delta.compareTo(BigDecimal.ZERO) == 0) continue;
            productRepository.findByIdForUpdate(pid).ifPresent(p -> {
                BigDecimal currentBar = p.getBarStock() != null ? p.getBarStock() : BigDecimal.ZERO;
                p.setBarStock(currentBar.add(delta).max(BigDecimal.ZERO));
                productRepository.save(p);
            });
        }
    }

    @Transactional(readOnly = true)
    public ReconciliationResponse getReconciliation(LocalDate fromDate, LocalDate toDate, Long shiftId) {
        String shiftName = null;
        if (shiftId != null) {
            shiftName = shiftRepository.findById(shiftId)
                    .map(Shift::getName)
                    .orElse(null);
        }

        List<DailySalesLog> salesLogs = salesLogRepository.findByDateRangeAndOptionalShift(fromDate, toDate, shiftId);
        Map<Long, SalesAccumulator> soldMap = new LinkedHashMap<>();
        Map<Long, ProductAccumulator> productMap = new LinkedHashMap<>();

        for (DailySalesLog log : salesLogs) {
            for (DailySalesItem item : log.getItems()) {
                if (item.getSoldQty() <= 0) continue;
                MenuItem menuItem = item.getMenuItem();
                SalesAccumulator sa = soldMap.computeIfAbsent(menuItem.getId(), id -> new SalesAccumulator(menuItem));
                sa.soldQty += item.getSoldQty();

                for (MenuItemRecipe recipe : menuItem.getRecipes()) {
                    Product p = recipe.getProduct();
                    ProductAccumulator pa = productMap.computeIfAbsent(p.getId(), id -> new ProductAccumulator(p));
                    BigDecimal consumed = recipe.getQuantityPerUnit().multiply(BigDecimal.valueOf(item.getSoldQty()));
                    pa.theoreticalBase = pa.theoreticalBase.add(consumed);
                }
            }
        }

        // Actual transfer to Kho pha chế (STOCK_OUT) within the selected date/month range
        List<StockTransaction> stockOuts = transactionRepository.searchTransactions(
                fromDate, toDate, TransactionType.STOCK_OUT, shiftId, null, null, TransactionStatus.POSTED
        );
        for (StockTransaction tx : stockOuts) {
            for (StockTransactionItem item : tx.getItems()) {
                Product p = item.getProduct();
                ProductAccumulator pa = productMap.computeIfAbsent(p.getId(), id -> new ProductAccumulator(p));
                pa.actualOutWarehouse = pa.actualOutWarehouse.add(item.getQuantity());
            }
        }

        List<StockTransaction> wasteOuts = transactionRepository.searchTransactions(
                fromDate, toDate, TransactionType.WASTE_OUT, shiftId, null, null, TransactionStatus.POSTED
        );
        for (StockTransaction tx : wasteOuts) {
            for (StockTransactionItem item : tx.getItems()) {
                Product p = item.getProduct();
                ProductAccumulator pa = productMap.computeIfAbsent(p.getId(), id -> new ProductAccumulator(p));
                pa.wasteWarehouse = pa.wasteWarehouse.add(item.getQuantity());
            }
        }

        List<SalesItemOutput> soldSummary = soldMap.values().stream()
                .map(s -> new SalesItemOutput(
                        s.menuItem.getId(),
                        s.menuItem.getCode(),
                        s.menuItem.getName(),
                        s.soldQty,
                        inferSalesUnit(s.menuItem)
                ))
                .toList();

        List<ReconciliationRow> rows = productMap.values().stream()
                .map(pa -> {
                    Product p = pa.product;
                    BigDecimal rate = p.getConversionRate().compareTo(BigDecimal.ZERO) > 0
                            ? p.getConversionRate()
                            : BigDecimal.ONE;
                    String baseUnit = p.getBaseUnit() != null ? p.getBaseUnit() : p.getUnit();

                    BigDecimal actualOutBase = pa.actualOutWarehouse.multiply(rate);
                    BigDecimal wasteBase = pa.wasteWarehouse.multiply(rate);
                    BigDecimal theoreticalWarehouse = pa.theoreticalBase.divide(rate, 3, RoundingMode.HALF_UP);
                    BigDecimal varianceBase = actualOutBase.subtract(pa.theoreticalBase).subtract(wasteBase);
                    BigDecimal varianceWarehouse = varianceBase.divide(rate, 3, RoundingMode.HALF_UP);

                    BigDecimal variancePct = p.getAllowableVariance() != null
                            ? p.getAllowableVariance()
                            : BigDecimal.ZERO;
                    BigDecimal allowedBase = pa.theoreticalBase.compareTo(BigDecimal.ZERO) > 0
                            ? pa.theoreticalBase.multiply(variancePct)
                                    .divide(BigDecimal.valueOf(100), 3, RoundingMode.HALF_UP)
                            : BigDecimal.ZERO;

                    String evaluation;
                    if (pa.theoreticalBase.compareTo(BigDecimal.ZERO) > 0 && actualOutBase.compareTo(BigDecimal.ZERO) == 0) {
                        evaluation = "MISSING_STOCK_OUT";
                    } else if (varianceBase.compareTo(BigDecimal.ZERO) == 0) {
                        evaluation = "MATCHED";
                    } else if (varianceBase.abs().compareTo(allowedBase) <= 0) {
                        evaluation = "WITHIN_ALLOWANCE";
                    } else {
                        evaluation = "OVER_VARIANCE";
                    }

                    return new ReconciliationRow(
                            p.getId(),
                            p.getCode(),
                            p.getName(),
                            p.getUnit(),
                            baseUnit,
                            rate,
                            variancePct,
                            "%",
                            pa.theoreticalBase,
                            theoreticalWarehouse,
                            actualOutBase,
                            pa.actualOutWarehouse,
                            wasteBase,
                            pa.wasteWarehouse,
                            varianceBase,
                            varianceWarehouse,
                            evaluation
                    );
                })
                .sorted(Comparator.comparing(ReconciliationRow::productCode))
                .toList();

        return new ReconciliationResponse(fromDate, fromDate, toDate, shiftId, shiftName, soldSummary, rows);
    }

    private static String inferSalesUnit(MenuItem menuItem) {
        if (menuItem == null) return "ly";
        String combined = ((menuItem.getCategory() != null ? menuItem.getCategory() : "") + " "
                + (menuItem.getName() != null ? menuItem.getName() : "")).toLowerCase(Locale.ROOT);
        if (combined.contains("bánh") || combined.contains("croissant") || combined.contains("muffin")
                || combined.contains("cookie") || combined.contains("tiramisu") || combined.contains("mousse")
                || combined.contains("cake") || combined.contains("pastry")) {
            return "cái";
        }
        return "ly";
    }

    private static class SalesAccumulator {
        final MenuItem menuItem;
        int soldQty = 0;

        SalesAccumulator(MenuItem menuItem) {
            this.menuItem = menuItem;
        }
    }

    private static class ProductAccumulator {
        final Product product;
        BigDecimal theoreticalBase = BigDecimal.ZERO;
        BigDecimal actualOutWarehouse = BigDecimal.ZERO;
        BigDecimal wasteWarehouse = BigDecimal.ZERO;

        ProductAccumulator(Product product) {
            this.product = product;
        }
    }
}
