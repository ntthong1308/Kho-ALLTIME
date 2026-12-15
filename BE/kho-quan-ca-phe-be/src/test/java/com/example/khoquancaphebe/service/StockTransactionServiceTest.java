package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.dto.transaction.CreateTransactionRequest;
import com.example.khoquancaphebe.dto.transaction.TransactionResponse;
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
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class StockTransactionServiceTest {

    @Mock
    private StockTransactionRepository transactionRepository;
    @Mock
    private ProductRepository productRepository;
    @Mock
    private ShiftRepository shiftRepository;
    @Mock
    private BranchRepository branchRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private AuthService authService;
    @Mock
    private AuditLogService auditLogService;
    @Mock
    private DiscordAlertService discordAlertService;

    @InjectMocks
    private StockTransactionService transactionService;

    @Test
    void stockOut_transfersFromMainStockToBarStock_andDeleteRevertsBoth() {
        User admin = User.builder().id(1L).username("admin").fullName("Admin").role(UserRole.ADMIN).isActive(true).build();
        Shift shift = Shift.builder().id(1L).name("Ca A1").isActive(true).build();
        Product product = Product.builder()
                .id(5L)
                .code("AT01")
                .name("Syrup")
                .unit("Chai")
                .currentStock(new BigDecimal("10"))
                .barStock(new BigDecimal("1"))
                .minStock(BigDecimal.ONE)
                .conversionRate(BigDecimal.ONE)
                .allowableVariance(BigDecimal.ZERO)
                .isActive(true)
                .build();

        when(authService.getCurrentUserEntity()).thenReturn(admin);
        when(shiftRepository.findById(1L)).thenReturn(Optional.of(shift));
        when(productRepository.findById(5L)).thenReturn(Optional.of(product));
        when(transactionRepository.existsByCode(anyString())).thenReturn(false);
        when(transactionRepository.save(any(StockTransaction.class))).thenAnswer(inv -> {
            StockTransaction tx = inv.getArgument(0);
            tx.setId(99L);
            return tx;
        });

        CreateTransactionRequest req = new CreateTransactionRequest(
                TransactionType.STOCK_OUT,
                LocalDate.of(2026, 12, 14),
                1L,
                null,
                null,
                "Thong",
                "Xuat ca",
                null,
                List.of("/uploads/test.png"),
                List.of(new CreateTransactionRequest.TransactionItemRequest(5L, new BigDecimal("3"), null))
        );

        TransactionResponse created = transactionService.createTransaction(req);
        assertEquals(0, new BigDecimal("7").compareTo(product.getCurrentStock()));
        assertEquals(0, new BigDecimal("4").compareTo(product.getBarStock()));
        assertEquals(99L, created.id());

        // Now test deleteTransaction reverts both stocks
        StockTransaction savedTx = StockTransaction.builder()
                .id(99L)
                .code(created.code())
                .type(TransactionType.STOCK_OUT)
                .status(TransactionStatus.POSTED)
                .txDate(LocalDate.of(2026, 12, 14))
                .createdBy(admin)
                .build();
        savedTx.setItems(List.of(StockTransactionItem.builder()
                .transaction(savedTx)
                .product(product)
                .quantity(new BigDecimal("3"))
                .stockDelta(new BigDecimal("-3"))
                .stockBefore(new BigDecimal("10"))
                .stockAfter(new BigDecimal("7"))
                .build()));

        when(transactionRepository.findByIdWithDetails(99L)).thenReturn(Optional.of(savedTx));
        transactionService.deleteTransaction(99L);

        assertEquals(0, new BigDecimal("10").compareTo(product.getCurrentStock()));
        assertEquals(0, new BigDecimal("1").compareTo(product.getBarStock()));
        verify(transactionRepository).delete(savedTx);
    }

    @Test
    void loanFlow_defaultBranchUtTich_addsOnBorrowAndSubtractsOnReturn() {
        User admin = User.builder().id(1L).username("admin").fullName("Admin").role(UserRole.ADMIN).isActive(true).build();
        Branch utTich = Branch.builder().id(2L).name("Út Tịch").isActive(true).build();
        Product product = Product.builder()
                .id(5L)
                .code("AT01")
                .name("Đào ngâm")
                .unit("Lon")
                .currentStock(new BigDecimal("10"))
                .barStock(BigDecimal.ZERO)
                .minStock(BigDecimal.ONE)
                .conversionRate(BigDecimal.ONE)
                .allowableVariance(BigDecimal.ZERO)
                .isActive(true)
                .build();

        when(authService.getCurrentUserEntity()).thenReturn(admin);
        when(branchRepository.findById(2L)).thenReturn(Optional.of(utTich));
        when(productRepository.findById(5L)).thenReturn(Optional.of(product));
        when(transactionRepository.existsByCode(anyString())).thenReturn(false);
        when(transactionRepository.save(any(StockTransaction.class))).thenAnswer(inv -> {
            StockTransaction tx = inv.getArgument(0);
            tx.setId(101L);
            return tx;
        });

        CreateTransactionRequest borrowReq = new CreateTransactionRequest(
                TransactionType.LOAN_OUT,
                LocalDate.of(2026, 12, 15),
                null,
                2L,
                null,
                null,
                "Út Tịch mượn từ Ba Vân",
                null,
                null,
                List.of(new CreateTransactionRequest.TransactionItemRequest(5L, new BigDecimal("2"), false))
        );
        transactionService.createTransaction(borrowReq);
        assertEquals(0, new BigDecimal("12").compareTo(product.getCurrentStock()));

        CreateTransactionRequest returnReq = new CreateTransactionRequest(
                TransactionType.LOAN_RETURN,
                LocalDate.of(2026, 12, 15),
                null,
                2L,
                null,
                null,
                "Út Tịch trả lại Ba Vân",
                null,
                null,
                List.of(new CreateTransactionRequest.TransactionItemRequest(5L, new BigDecimal("2"), false))
        );
        transactionService.createTransaction(returnReq);
        assertEquals(0, new BigDecimal("10").compareTo(product.getCurrentStock()));
    }

    @Test
    void loanFlow_otherBranchBaVan_subtractsOnBorrowAndAddsOnReturn() {
        User admin = User.builder().id(1L).username("admin").fullName("Admin").role(UserRole.ADMIN).isActive(true).build();
        Branch baVan = Branch.builder().id(1L).name("Ba Vân").isActive(true).build();
        Product product = Product.builder()
                .id(5L)
                .code("AT01")
                .name("Đào ngâm")
                .unit("Lon")
                .currentStock(new BigDecimal("10"))
                .barStock(BigDecimal.ZERO)
                .minStock(BigDecimal.ONE)
                .conversionRate(BigDecimal.ONE)
                .allowableVariance(BigDecimal.ZERO)
                .isActive(true)
                .build();

        when(authService.getCurrentUserEntity()).thenReturn(admin);
        when(branchRepository.findById(1L)).thenReturn(Optional.of(baVan));
        when(productRepository.findById(5L)).thenReturn(Optional.of(product));
        when(transactionRepository.existsByCode(anyString())).thenReturn(false);
        when(transactionRepository.save(any(StockTransaction.class))).thenAnswer(inv -> {
            StockTransaction tx = inv.getArgument(0);
            tx.setId(102L);
            return tx;
        });

        CreateTransactionRequest borrowReq = new CreateTransactionRequest(
                TransactionType.LOAN_OUT,
                LocalDate.of(2026, 12, 15),
                null,
                1L,
                null,
                null,
                "Ba Vân mượn",
                null,
                null,
                List.of(new CreateTransactionRequest.TransactionItemRequest(5L, new BigDecimal("3"), false))
        );
        transactionService.createTransaction(borrowReq);
        assertEquals(0, new BigDecimal("7").compareTo(product.getCurrentStock()));

        CreateTransactionRequest returnReq = new CreateTransactionRequest(
                TransactionType.LOAN_RETURN,
                LocalDate.of(2026, 12, 15),
                null,
                1L,
                null,
                null,
                "Ba Vân trả",
                null,
                null,
                List.of(new CreateTransactionRequest.TransactionItemRequest(5L, new BigDecimal("3"), false))
        );
        transactionService.createTransaction(returnReq);
        assertEquals(0, new BigDecimal("10").compareTo(product.getCurrentStock()));
    }
}
