package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.config.ApiException;
import com.example.khoquancaphebe.dto.transaction.CancelTransactionRequest;
import com.example.khoquancaphebe.dto.transaction.CreateTransactionRequest;
import com.example.khoquancaphebe.dto.transaction.TransactionResponse;
import com.example.khoquancaphebe.entity.*;
import com.example.khoquancaphebe.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@RequiredArgsConstructor
public class StockTransactionService {

    private static final DateTimeFormatter CODE_DATE_FMT = DateTimeFormatter.BASIC_ISO_DATE;

    private final StockTransactionRepository transactionRepository;
    private final ProductRepository productRepository;
    private final ShiftRepository shiftRepository;
    private final BranchRepository branchRepository;
    private final UserRepository userRepository;
    private final AuthService authService;
    private final AuditLogService auditLogService;
    private final DiscordAlertService discordAlertService;

    @Transactional(readOnly = true)
    public List<TransactionResponse> listTransactions(
            LocalDate fromDate,
            LocalDate toDate,
            TransactionType type,
            Long shiftId,
            Long branchId,
            Long createdById,
            TransactionStatus status
    ) {
        return transactionRepository.searchTransactions(
                        fromDate, toDate, type, shiftId, branchId, createdById, status
                ).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public TransactionResponse getTransaction(Long id) {
        StockTransaction tx = transactionRepository.findByIdWithDetails(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy phiếu kho."));
        return toResponse(tx);
    }

    @Transactional
    public TransactionResponse createTransaction(CreateTransactionRequest request) {
        User currentActor = authService.getCurrentUserEntity();
        if (request.type() == TransactionType.STOCKTAKE && currentActor.getRole() != UserRole.ADMIN) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Chỉ tài khoản ADMIN mới được tạo phiếu kiểm kê.");
        }
        User creator = currentActor;
        String customStaffPrefix = null;
        if (request.staffUserId() != null) {
            creator = userRepository.findById(request.staffUserId())
                    .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Nhân viên được chọn không tồn tại."));
        } else if (request.staffName() != null && !request.staffName().isBlank()) {
            String typedName = request.staffName().trim();
            Optional<User> matched = userRepository.findAllByOrderByIdAsc().stream()
                    .filter(u -> u.getFullName().equalsIgnoreCase(typedName))
                    .findFirst();
            if (matched.isPresent()) {
                creator = matched.get();
            } else {
                customStaffPrefix = "[NV: " + typedName + "]";
            }
        }

        String trimmedNote = request.note() == null ? null : request.note().trim();
        if (trimmedNote != null && trimmedNote.isEmpty()) {
            trimmedNote = null;
        }
        List<String> cleanImageUrls = new ArrayList<>();
        if (request.imageUrls() != null) {
            for (String u : request.imageUrls()) {
                if (u != null && !u.isBlank()) {
                    cleanImageUrls.add(u.trim());
                }
            }
        }
        if (cleanImageUrls.isEmpty() && request.imageUrl() != null && !request.imageUrl().isBlank()) {
            cleanImageUrls.add(request.imageUrl().trim());
        }
        String storedImageUrl = cleanImageUrls.isEmpty() ? null : String.join(",", cleanImageUrls);
        validateHeader(request.type(), request.shiftId(), request.branchId(), trimmedNote, cleanImageUrls);
        if (customStaffPrefix != null) {
            trimmedNote = trimmedNote == null ? customStaffPrefix : customStaffPrefix + " " + trimmedNote;
        }

        Shift shift = null;
        if (request.shiftId() != null) {
            shift = shiftRepository.findById(request.shiftId())
                    .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Ca làm việc không tồn tại."));
        }

        Branch branch = null;
        if (request.branchId() != null) {
            branch = branchRepository.findById(request.branchId())
                    .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Chi nhánh không tồn tại."));
        }

        Set<Long> seenProductIds = new HashSet<>();
        for (CreateTransactionRequest.TransactionItemRequest itemReq : request.items()) {
            if (!seenProductIds.add(itemReq.productId())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Mỗi nguyên liệu chỉ được xuất hiện 1 dòng trong cùng phiếu.");
            }
            if (request.type() != TransactionType.STOCKTAKE && itemReq.quantity().compareTo(BigDecimal.ZERO) <= 0) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Số lượng phải lớn hơn 0.");
            }
        }

        StockTransaction tx = StockTransaction.builder()
                .code(generateCode(request.type(), request.txDate()))
                .type(request.type())
                .txDate(request.txDate())
                .shift(shift)
                .branch(branch)
                .createdBy(creator)
                .note(trimmedNote)
                .imageUrl(storedImageUrl)
                .status(TransactionStatus.POSTED)
                .build();

        List<CreateTransactionRequest.TransactionItemRequest> sortedItems = request.items().stream()
                .sorted(Comparator.comparing(CreateTransactionRequest.TransactionItemRequest::productId))
                .toList();

        List<StockTransactionItem> txItems = new ArrayList<>();
        for (CreateTransactionRequest.TransactionItemRequest itemReq : sortedItems) {
            Product product = productRepository.findByIdForUpdate(itemReq.productId())
                    .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Không tìm thấy nguyên liệu ID " + itemReq.productId()));

            BigDecimal before = product.getCurrentStock();
            boolean waiveReturn = request.type() == TransactionType.LOAN_RETURN && Boolean.TRUE.equals(itemReq.waiveReturn());
            BigDecimal delta = computeDelta(request.type(), itemReq.quantity(), before, waiveReturn, branch);
            BigDecimal after = before.add(delta);

            if (after.compareTo(BigDecimal.ZERO) < 0) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        String.format("Nguyên liệu [%s] %s không đủ tồn kho (hiện còn %s %s).",
                                product.getCode(), product.getName(), before.stripTrailingZeros().toPlainString(), product.getUnit())
                );
            }

            BigDecimal recordedQty = request.type() == TransactionType.STOCKTAKE
                    ? delta.abs()
                    : itemReq.quantity();

            product.setCurrentStock(after);
            if (request.type() == TransactionType.STOCK_OUT) {
                BigDecimal currentBar = product.getBarStock() != null ? product.getBarStock() : BigDecimal.ZERO;
                product.setBarStock(currentBar.add(itemReq.quantity()));
            } else if (request.type() == TransactionType.WASTE_OUT) {
                BigDecimal currentBar = product.getBarStock() != null ? product.getBarStock() : BigDecimal.ZERO;
                product.setBarStock(currentBar.subtract(itemReq.quantity()).max(BigDecimal.ZERO));
            }
            productRepository.save(product);

            txItems.add(StockTransactionItem.builder()
                    .transaction(tx)
                    .product(product)
                    .quantity(recordedQty)
                    .stockDelta(delta)
                    .stockBefore(before)
                    .stockAfter(after)
                    .waiveReturn(waiveReturn)
                    .build());
        }

        tx.setItems(txItems);
        StockTransaction saved = transactionRepository.save(tx);

        AuditAction auditAction = request.type() == TransactionType.STOCKTAKE
                ? AuditAction.STOCKTAKE_ADJUST
                : AuditAction.CREATE;

        auditLogService.log(
                AuditEntityType.TRANSACTION,
                String.valueOf(saved.getId()),
                auditAction,
                currentActor,
                null,
                snapshotOf(saved),
                trimmedNote != null ? trimmedNote : "Tạo phiếu " + saved.getCode()
        );

        List<Product> lowStockAlerts = saved.getItems().stream()
                .filter(i -> i.getStockDelta().compareTo(BigDecimal.ZERO) < 0)
                .map(StockTransactionItem::getProduct)
                .filter(p -> {
                    BigDecimal cur = p.getCurrentStock() != null ? p.getCurrentStock() : BigDecimal.ZERO;
                    BigDecimal min = p.getMinStock() != null ? p.getMinStock() : BigDecimal.ZERO;
                    return cur.compareTo(min) <= 0;
                })
                .distinct()
                .toList();
        if (!lowStockAlerts.isEmpty()) {
            discordAlertService.notifyLowStockItemsAsync(saved.getCode(), lowStockAlerts);
        }

        return toResponse(saved);
    }

    @Transactional
    public TransactionResponse cancelTransaction(Long id, CancelTransactionRequest request) {
        StockTransaction tx = transactionRepository.findByIdWithDetails(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy phiếu kho."));

        if (tx.getStatus() == TransactionStatus.CANCELLED) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Phiếu này đã được hủy trước đó.");
        }

        Map<String, Object> oldSnapshot = snapshotOf(tx);
        for (StockTransactionItem item : tx.getItems()) {
            Product product = item.getProduct();
            BigDecimal reversedStock = product.getCurrentStock().subtract(item.getStockDelta());
            if (reversedStock.compareTo(BigDecimal.ZERO) < 0) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        String.format("Không thể hủy phiếu vì tồn kho [%s] %s sẽ bị âm.", product.getCode(), product.getName())
                );
            }
            product.setCurrentStock(reversedStock);
            if (tx.getType() == TransactionType.STOCK_OUT) {
                BigDecimal currentBar = product.getBarStock() != null ? product.getBarStock() : BigDecimal.ZERO;
                product.setBarStock(currentBar.subtract(item.getQuantity()).max(BigDecimal.ZERO));
            } else if (tx.getType() == TransactionType.WASTE_OUT) {
                BigDecimal currentBar = product.getBarStock() != null ? product.getBarStock() : BigDecimal.ZERO;
                product.setBarStock(currentBar.add(item.getQuantity()));
            }
            productRepository.save(product);
        }

        tx.setStatus(TransactionStatus.CANCELLED);
        String reason = request.reason().trim();
        tx.setNote((tx.getNote() != null ? tx.getNote() + " | " : "") + "[ĐÃ HỦY: " + reason + "]");
        StockTransaction saved = transactionRepository.save(tx);

        auditLogService.log(
                AuditEntityType.TRANSACTION,
                String.valueOf(saved.getId()),
                AuditAction.CANCEL,
                authService.getCurrentUserEntity(),
                oldSnapshot,
                snapshotOf(saved),
                reason
        );

        return toResponse(saved);
    }

    @Transactional
    public void deleteTransaction(Long id) {
        StockTransaction tx = transactionRepository.findByIdWithDetails(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy phiếu kho."));

        Map<String, Object> oldSnapshot = snapshotOf(tx);
        if (tx.getStatus() == TransactionStatus.POSTED) {
            for (StockTransactionItem item : tx.getItems()) {
                Product product = item.getProduct();
                BigDecimal revertedStock = product.getCurrentStock().subtract(item.getStockDelta());
                if (revertedStock.compareTo(BigDecimal.ZERO) < 0) {
                    throw new ApiException(
                            HttpStatus.BAD_REQUEST,
                            String.format("Không thể xóa phiếu vì tồn kho [%s] %s sẽ bị âm.", product.getCode(), product.getName())
                    );
                }
                product.setCurrentStock(revertedStock);
                if (tx.getType() == TransactionType.STOCK_OUT) {
                    BigDecimal currentBar = product.getBarStock() != null ? product.getBarStock() : BigDecimal.ZERO;
                    product.setBarStock(currentBar.subtract(item.getQuantity()).max(BigDecimal.ZERO));
                } else if (tx.getType() == TransactionType.WASTE_OUT) {
                    BigDecimal currentBar = product.getBarStock() != null ? product.getBarStock() : BigDecimal.ZERO;
                    product.setBarStock(currentBar.add(item.getQuantity()));
                }
                productRepository.save(product);
            }
        }

        String txCode = tx.getCode();
        String txIdStr = String.valueOf(tx.getId());
        transactionRepository.delete(tx);

        auditLogService.log(
                AuditEntityType.TRANSACTION,
                txIdStr,
                AuditAction.CANCEL,
                authService.getCurrentUserEntity(),
                oldSnapshot,
                null,
                "Xóa phiếu " + txCode + " và hoàn lại tồn kho"
        );
    }

    private void validateHeader(TransactionType type, Long shiftId, Long branchId, String note, List<String> imageUrls) {
        if (type == TransactionType.STOCK_OUT && shiftId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Phiếu xuất kho bắt buộc chọn Ca làm việc.");
        }
        if ((type == TransactionType.WASTE_OUT || type == TransactionType.STOCKTAKE) && note == null) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    type == TransactionType.WASTE_OUT
                            ? "Phiếu xuất hủy bắt buộc nhập lý do."
                            : "Phiếu kiểm kê bắt buộc nhập lý do."
            );
        }
        if ((type == TransactionType.LOAN_OUT || type == TransactionType.LOAN_RETURN) && branchId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Phiếu mượn/trả chi nhánh bắt buộc chọn Chi nhánh.");
        }
        boolean requiresImage = type == TransactionType.STOCK_IN
                || type == TransactionType.STOCK_OUT
                || type == TransactionType.WASTE_OUT
                || type == TransactionType.STOCKTAKE
                || type == TransactionType.LOAN_OUT
                || type == TransactionType.LOAN_RETURN;
        if (requiresImage && (imageUrls == null || imageUrls.isEmpty())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng đính kèm ít nhất 1 hình ảnh minh chứng trước khi tạo phiếu.");
        }
    }

    private BigDecimal computeDelta(
            TransactionType type,
            BigDecimal qtyOrActual,
            BigDecimal before,
            boolean waiveReturn,
            Branch branch
    ) {
        boolean isDefaultBranch = isDefaultBranch(branch);
        return switch (type) {
            case STOCK_IN -> qtyOrActual;
            case STOCK_OUT -> qtyOrActual.negate();
            case WASTE_OUT -> BigDecimal.ZERO;
            case STOCKTAKE -> qtyOrActual.subtract(before);
            case LOAN_OUT -> isDefaultBranch ? qtyOrActual : qtyOrActual.negate();
            case LOAN_RETURN -> waiveReturn
                    ? BigDecimal.ZERO
                    : (isDefaultBranch ? qtyOrActual.negate() : qtyOrActual);
        };
    }

    public static boolean isDefaultBranch(Branch branch) {
        if (branch == null || branch.getName() == null) {
            return false;
        }
        String normalized = Normalizer.normalize(branch.getName(), Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'D')
                .toLowerCase(Locale.ROOT)
                .trim();
        return normalized.equals("ut tich") || normalized.contains("ut tich");
    }

    private String generateCode(TransactionType type, LocalDate txDate) {
        String prefix = switch (type) {
            case STOCK_IN -> "PN";
            case STOCK_OUT -> "PX";
            case WASTE_OUT -> "PH";
            case STOCKTAKE -> "KK";
            case LOAN_OUT -> "MC";
            case LOAN_RETURN -> "TC";
        };
        String datePart = txDate.format(CODE_DATE_FMT);
        String code;
        do {
            String suffix = UUID.randomUUID().toString().substring(0, 4).toUpperCase(Locale.ROOT);
            code = prefix + "-" + datePart + "-" + suffix;
        } while (transactionRepository.existsByCode(code));
        return code;
    }

    public TransactionResponse toResponse(StockTransaction tx) {
        List<TransactionResponse.TransactionItemResponse> itemDtos = tx.getItems().stream()
                .map(i -> new TransactionResponse.TransactionItemResponse(
                        i.getId(),
                        i.getProduct().getId(),
                        i.getProduct().getCode(),
                        i.getProduct().getName(),
                        i.getProduct().getUnit(),
                        i.getQuantity(),
                        i.getStockDelta(),
                        i.getStockBefore(),
                        i.getStockAfter(),
                        i.getWaiveReturn()
                ))
                .toList();

        List<String> imageUrls = parseImageUrls(tx.getImageUrl());
        return new TransactionResponse(
                tx.getId(),
                tx.getCode(),
                tx.getType().name(),
                tx.getTxDate(),
                tx.getShift() != null ? tx.getShift().getId() : null,
                tx.getShift() != null ? tx.getShift().getName() : null,
                tx.getBranch() != null ? tx.getBranch().getId() : null,
                tx.getBranch() != null ? tx.getBranch().getName() : null,
                tx.getCreatedBy().getId(),
                tx.getCreatedBy().getFullName(),
                tx.getNote(),
                imageUrls.isEmpty() ? null : imageUrls.get(0),
                imageUrls,
                tx.getStatus().name(),
                tx.getCreatedAt(),
                itemDtos
        );
    }

    private List<String> parseImageUrls(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    private Map<String, Object> snapshotOf(StockTransaction tx) {
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("id", tx.getId());
        snap.put("code", tx.getCode());
        snap.put("type", tx.getType().name());
        snap.put("txDate", tx.getTxDate().toString());
        snap.put("status", tx.getStatus().name());
        snap.put("note", tx.getNote());
        snap.put("items", tx.getItems().stream().map(i -> Map.of(
                "productId", i.getProduct().getId(),
                "productCode", i.getProduct().getCode(),
                "quantity", i.getQuantity(),
                "stockDelta", i.getStockDelta(),
                "stockBefore", i.getStockBefore(),
                "stockAfter", i.getStockAfter(),
                "waiveReturn", i.getWaiveReturn()
        )).toList());
        return snap;
    }
}
