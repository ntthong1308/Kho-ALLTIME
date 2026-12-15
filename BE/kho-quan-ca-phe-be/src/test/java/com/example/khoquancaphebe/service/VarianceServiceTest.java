package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.dto.variance.VarianceDtos.ReconciliationResponse;
import com.example.khoquancaphebe.dto.variance.VarianceDtos.ReconciliationRow;
import com.example.khoquancaphebe.entity.*;
import com.example.khoquancaphebe.repository.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VarianceServiceTest {

    @Mock
    private DailySalesLogRepository salesLogRepository;
    @Mock
    private MenuItemRepository menuItemRepository;
    @Mock
    private ShiftRepository shiftRepository;
    @Mock
    private ProductRepository productRepository;
    @Mock
    private StockTransactionRepository transactionRepository;
    @Mock
    private AuthService authService;
    @Mock
    private AuditLogService auditLogService;

    @InjectMocks
    private VarianceService varianceService;

    private StockTransaction buildTx(TransactionType type, Product product, BigDecimal qty) {
        StockTransaction tx = StockTransaction.builder()
                .id(1L)
                .code("PX-TEST")
                .type(type)
                .status(TransactionStatus.POSTED)
                .txDate(LocalDate.of(2026, 12, 10))
                .build();
        tx.setItems(List.of(StockTransactionItem.builder()
                .transaction(tx)
                .product(product)
                .quantity(qty)
                .stockDelta(qty.negate())
                .stockBefore(BigDecimal.TEN)
                .stockAfter(BigDecimal.TEN.subtract(qty))
                .build()));
        return tx;
    }

    @Test
    void reconciliation_evaluatesPercentageAllowanceCorrectly() {
        // 1 Goi = 1000 Gram, allowableVariance = 5 (%)
        Product coffee = Product.builder()
                .id(10L)
                .code("AT30")
                .name("CA PHE")
                .unit("Gói")
                .baseUnit("Gram")
                .conversionRate(new BigDecimal("1000"))
                .allowableVariance(new BigDecimal("5"))
                .varianceUnit("%")
                .minStock(BigDecimal.ONE)
                .currentStock(BigDecimal.TEN)
                .barStock(BigDecimal.ZERO)
                .build();

        MenuItem espresso = MenuItem.builder()
                .id(1L)
                .code("ESP")
                .name("Espresso")
                .build();
        espresso.setRecipes(List.of(MenuItemRecipe.builder()
                .menuItem(espresso)
                .product(coffee)
                .quantityPerUnit(new BigDecimal("20")) // 20g/cup
                .build()));

        DailySalesLog salesLog = DailySalesLog.builder()
                .id(1L)
                .salesDate(LocalDate.of(2026, 12, 10))
                .build();
        // 50 cups * 20g = 1000g theoretical; 5% of 1000g = 50g allowance
        salesLog.setItems(List.of(DailySalesItem.builder()
                .salesLog(salesLog)
                .menuItem(espresso)
                .soldQty(50)
                .build()));

        LocalDate from = LocalDate.of(2026, 12, 1);
        LocalDate to = LocalDate.of(2026, 12, 31);

        when(salesLogRepository.findByDateRangeAndOptionalShift(from, to, null))
                .thenReturn(List.of(salesLog));
        // Actual out: 1.04 Goi = 1040g -> variance +40g <= 50g -> WITHIN_ALLOWANCE
        when(transactionRepository.searchTransactions(
                eq(from), eq(to), eq(TransactionType.STOCK_OUT), isNull(), isNull(), isNull(), eq(TransactionStatus.POSTED)))
                .thenReturn(List.of(buildTx(TransactionType.STOCK_OUT, coffee, new BigDecimal("1.04"))));
        when(transactionRepository.searchTransactions(
                eq(from), eq(to), eq(TransactionType.WASTE_OUT), isNull(), isNull(), isNull(), eq(TransactionStatus.POSTED)))
                .thenReturn(List.of());

        ReconciliationResponse res = varianceService.getReconciliation(from, to, null);
        assertEquals(1, res.rows().size());
        ReconciliationRow row = res.rows().get(0);
        assertEquals("WITHIN_ALLOWANCE", row.evaluation());
        assertEquals(0, new BigDecimal("40.00").compareTo(row.varianceBaseQty()));

        // Now test 1.10 Goi = 1100g -> variance +100g > 50g -> OVER_VARIANCE
        when(transactionRepository.searchTransactions(
                eq(from), eq(to), eq(TransactionType.STOCK_OUT), isNull(), isNull(), isNull(), eq(TransactionStatus.POSTED)))
                .thenReturn(List.of(buildTx(TransactionType.STOCK_OUT, coffee, new BigDecimal("1.10"))));

        ReconciliationResponse overRes = varianceService.getReconciliation(from, to, null);
        assertEquals("OVER_VARIANCE", overRes.rows().get(0).evaluation());

        // Now test 0 stock out -> MISSING_STOCK_OUT
        when(transactionRepository.searchTransactions(
                eq(from), eq(to), eq(TransactionType.STOCK_OUT), isNull(), isNull(), isNull(), eq(TransactionStatus.POSTED)))
                .thenReturn(List.of());

        ReconciliationResponse missingRes = varianceService.getReconciliation(from, to, null);
        assertEquals("MISSING_STOCK_OUT", missingRes.rows().get(0).evaluation());
    }
}
