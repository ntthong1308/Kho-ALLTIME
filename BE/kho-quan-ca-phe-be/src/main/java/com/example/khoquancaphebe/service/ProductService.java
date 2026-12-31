package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.config.ApiException;
import com.example.khoquancaphebe.dto.product.*;
import com.example.khoquancaphebe.entity.*;
import com.example.khoquancaphebe.repository.DailySalesLogRepository;
import com.example.khoquancaphebe.repository.MenuItemRecipeRepository;
import com.example.khoquancaphebe.repository.ProductRepository;
import com.example.khoquancaphebe.repository.StockTransactionItemRepository;
import com.example.khoquancaphebe.repository.StockTransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;

@Service
@RequiredArgsConstructor
public class ProductService {

    private final ProductRepository productRepository;
    private final StockTransactionItemRepository transactionItemRepository;
    private final StockTransactionRepository transactionRepository;
    private final MenuItemRecipeRepository menuItemRecipeRepository;
    private final DailySalesLogRepository dailySalesLogRepository;
    private final AuditLogService auditLogService;
    private final AuthService authService;

    @Transactional(readOnly = true)
    public List<ProductResponse> listProducts(String search, String status, Boolean activeOnly) {
        Map<Long, StockTransactionItemRepository.ProductStockAggregate> movementMap = buildMovementMap();
        String normalizedSearch = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        String normalizedStatus = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);

        return productRepository.findAllByOrderByCodeAsc().stream()
                .filter(p -> !Boolean.TRUE.equals(activeOnly) || Boolean.TRUE.equals(p.getIsActive()))
                .map(p -> toResponse(p, movementMap.get(p.getId())))
                .filter(dto -> normalizedSearch.isEmpty()
                        || dto.code().toLowerCase(Locale.ROOT).contains(normalizedSearch)
                        || dto.name().toLowerCase(Locale.ROOT).contains(normalizedSearch))
                .filter(dto -> normalizedStatus.isEmpty() || "ALL".equals(normalizedStatus)
                        || dto.stockStatus().equals(normalizedStatus))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ProductResponse> getOrderSuggestions() {
        Map<Long, StockTransactionItemRepository.ProductStockAggregate> movementMap = buildMovementMap();
        return productRepository.findByIsActiveTrueOrderByCodeAsc().stream()
                .map(p -> toResponse(p, movementMap.get(p.getId())))
                .filter(dto -> !"IN_STOCK".equals(dto.stockStatus()))
                .sorted(Comparator
                        .comparing((ProductResponse r) -> "OUT_OF_STOCK".equals(r.stockStatus()) ? 0 : 1)
                        .thenComparing(ProductResponse::currentStock))
                .toList();
    }

    @Transactional
    public ProductResponse createProduct(ProductCreateRequest req) {
        String code = req.code().trim().toUpperCase(Locale.ROOT);
        if (productRepository.existsByCodeIgnoreCase(code)) {
            throw new ApiException(HttpStatus.CONFLICT, "Mã nguyên liệu " + code + " đã tồn tại.");
        }

        String baseUnit = blankToNull(req.baseUnit());
        String varianceUnit = blankToNull(req.varianceUnit());
        if (varianceUnit == null) {
            varianceUnit = baseUnit != null ? baseUnit : req.unit().trim();
        }

        Product product = Product.builder()
                .code(code)
                .name(req.name().trim())
                .unit(req.unit().trim())
                .baseUnit(baseUnit)
                .conversionRate(req.conversionRate())
                .allowableVariance(req.allowableVariance())
                .varianceUnit(varianceUnit)
                .minStock(req.minStock())
                .currentStock(req.currentStock() != null ? req.currentStock() : BigDecimal.ZERO)
                .isActive(req.isActive() == null || req.isActive())
                .build();

        Product saved = productRepository.save(product);
        User actor = authService.getCurrentUserEntity();
        auditLogService.log(
                AuditEntityType.PRODUCT,
                String.valueOf(saved.getId()),
                AuditAction.CREATE,
                actor,
                null,
                snapshotOf(saved),
                "Thêm mới nguyên liệu " + saved.getCode()
        );
        return toResponse(saved, null);
    }

    @Transactional
    public ProductResponse updateProduct(Long id, ProductUpdateRequest req) {
        Product product = findById(id);
        Map<String, Object> oldSnapshot = snapshotOf(product);
        BigDecimal oldConversion = product.getConversionRate();

        String newCode = req.code().trim().toUpperCase(Locale.ROOT);
        if (!product.getCode().equalsIgnoreCase(newCode) && productRepository.existsByCodeIgnoreCase(newCode)) {
            throw new ApiException(HttpStatus.CONFLICT, "Mã nguyên liệu " + newCode + " đã tồn tại.");
        }

        String baseUnit = blankToNull(req.baseUnit());
        String varianceUnit = blankToNull(req.varianceUnit());
        if (varianceUnit == null) {
            varianceUnit = baseUnit != null ? baseUnit : req.unit().trim();
        }

        product.setCode(newCode);
        product.setName(req.name().trim());
        product.setUnit(req.unit().trim());
        product.setBaseUnit(baseUnit);
        product.setConversionRate(req.conversionRate());
        product.setAllowableVariance(req.allowableVariance());
        product.setVarianceUnit(varianceUnit);
        product.setMinStock(req.minStock());
        if (req.isActive() != null) {
            product.setIsActive(req.isActive());
        }

        Product saved = productRepository.save(product);
        AuditAction action = oldConversion.compareTo(saved.getConversionRate()) != 0
                ? AuditAction.CONVERSION_UPDATE
                : AuditAction.UPDATE;

        auditLogService.log(
                AuditEntityType.PRODUCT,
                String.valueOf(saved.getId()),
                action,
                authService.getCurrentUserEntity(),
                oldSnapshot,
                snapshotOf(saved),
                "Cập nhật danh mục nguyên liệu " + saved.getCode()
        );

        Map<Long, StockTransactionItemRepository.ProductStockAggregate> movementMap = buildMovementMap();
        return toResponse(saved, movementMap.get(saved.getId()));
    }

    @Transactional
    public ProductResponse updateBarStock(Long id, BigDecimal newBarStock) {
        if (newBarStock == null || newBarStock.compareTo(BigDecimal.ZERO) < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Tồn kho pha chế không được âm.");
        }
        Product product = findById(id);
        BigDecimal oldBarStock = product.getBarStock() != null ? product.getBarStock() : BigDecimal.ZERO;
        product.setBarStock(newBarStock);
        Product saved = productRepository.save(product);

        auditLogService.log(
                AuditEntityType.PRODUCT,
                String.valueOf(saved.getId()),
                AuditAction.UPDATE,
                authService.getCurrentUserEntity(),
                Map.of("barStock", oldBarStock),
                Map.of("barStock", saved.getBarStock()),
                "Điều chỉnh tồn kho pha chế cho " + saved.getCode()
        );

        Map<Long, StockTransactionItemRepository.ProductStockAggregate> movementMap = buildMovementMap();
        return toResponse(saved, movementMap.get(saved.getId()));
    }

    @Transactional
    public ProductResponse toggleActive(Long id) {
        Product product = findById(id);
        Map<String, Object> oldSnapshot = snapshotOf(product);
        product.setIsActive(!Boolean.TRUE.equals(product.getIsActive()));
        Product saved = productRepository.save(product);

        auditLogService.log(
                AuditEntityType.PRODUCT,
                String.valueOf(saved.getId()),
                AuditAction.UPDATE,
                authService.getCurrentUserEntity(),
                oldSnapshot,
                snapshotOf(saved),
                Boolean.TRUE.equals(saved.getIsActive()) ? "Mở bán lại nguyên liệu" : "Ngừng bán nguyên liệu"
        );

        Map<Long, StockTransactionItemRepository.ProductStockAggregate> movementMap = buildMovementMap();
        return toResponse(saved, movementMap.get(saved.getId()));
    }

    @Transactional
    public void deleteProduct(Long id) {
        Product product = findById(id);
        if (transactionItemRepository.existsByProductId(id)) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "Không thể xóa nguyên liệu [" + product.getCode() + "] vì đã phát sinh phiếu kho. Hãy tắt trạng thái kinh doanh thay thế."
            );
        }
        if (menuItemRecipeRepository.existsByProductId(id)) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "Không thể xóa nguyên liệu [" + product.getCode() + "] vì đang nằm trong công thức món. Hãy gỡ khỏi công thức trước hoặc tắt trạng thái kinh doanh."
            );
        }

        Map<String, Object> oldSnapshot = snapshotOf(product);
        String productIdStr = String.valueOf(product.getId());
        String productCode = product.getCode();
        productRepository.delete(product);

        auditLogService.log(
                AuditEntityType.PRODUCT,
                productIdStr,
                AuditAction.CANCEL,
                authService.getCurrentUserEntity(),
                oldSnapshot,
                null,
                "Xóa nguyên liệu " + productCode
        );
    }

    @Transactional
    public ProductImportResult importProducts(ProductImportRequest request) {
        int created = 0;
        int updated = 0;
        List<String> errors = new ArrayList<>();
        User actor = authService.getCurrentUserEntity();

        List<ProductImportRequest.ProductImportRow> rows = request.rows();
        for (int idx = 0; idx < rows.size(); idx++) {
            ProductImportRequest.ProductImportRow row = rows.get(idx);
            int lineNo = idx + 1;
            String code = row.code() == null ? "" : row.code().trim().toUpperCase(Locale.ROOT);
            String name = row.name() == null ? "" : row.name().trim();
            String unit = row.unit() == null ? "" : row.unit().trim();

            if (code.isEmpty() || name.isEmpty() || unit.isEmpty()) {
                errors.add("Dòng " + lineNo + ": Thiếu mã, tên hoặc ĐVT kho.");
                continue;
            }

            BigDecimal conversionRate = row.conversionRate() != null && row.conversionRate().compareTo(BigDecimal.ZERO) > 0
                    ? row.conversionRate()
                    : BigDecimal.ONE;
            BigDecimal allowableVariance = row.allowableVariance() != null && row.allowableVariance().compareTo(BigDecimal.ZERO) >= 0
                    ? row.allowableVariance()
                    : BigDecimal.ZERO;
            BigDecimal minStock = row.minStock() != null && row.minStock().compareTo(BigDecimal.ZERO) >= 0
                    ? row.minStock()
                    : BigDecimal.ZERO;
            String baseUnit = blankToNull(row.baseUnit());
            String varianceUnit = blankToNull(row.varianceUnit());
            if (varianceUnit == null) {
                varianceUnit = baseUnit != null ? baseUnit : unit;
            }

            Optional<Product> existingOpt = productRepository.findByCodeIgnoreCase(code);
            if (existingOpt.isPresent()) {
                Product existing = existingOpt.get();
                Map<String, Object> oldSnap = snapshotOf(existing);
                existing.setName(name);
                existing.setUnit(unit);
                existing.setBaseUnit(baseUnit);
                existing.setConversionRate(conversionRate);
                existing.setAllowableVariance(allowableVariance);
                existing.setVarianceUnit(varianceUnit);
                existing.setMinStock(minStock);
                if (row.isActive() != null) {
                    existing.setIsActive(row.isActive());
                }
                Product saved = productRepository.save(existing);
                auditLogService.log(
                        AuditEntityType.PRODUCT,
                        String.valueOf(saved.getId()),
                        AuditAction.UPDATE,
                        actor,
                        oldSnap,
                        snapshotOf(saved),
                        "Import CSV cập nhật " + saved.getCode()
                );
                updated++;
            } else {
                BigDecimal initialStock = row.currentStock() != null && row.currentStock().compareTo(BigDecimal.ZERO) >= 0
                        ? row.currentStock()
                        : BigDecimal.ZERO;
                Product createdProduct = productRepository.save(Product.builder()
                        .code(code)
                        .name(name)
                        .unit(unit)
                        .baseUnit(baseUnit)
                        .conversionRate(conversionRate)
                        .allowableVariance(allowableVariance)
                        .varianceUnit(varianceUnit)
                        .minStock(minStock)
                        .currentStock(initialStock)
                        .isActive(row.isActive() == null || row.isActive())
                        .build());
                auditLogService.log(
                        AuditEntityType.PRODUCT,
                        String.valueOf(createdProduct.getId()),
                        AuditAction.CREATE,
                        actor,
                        null,
                        snapshotOf(createdProduct),
                        "Import CSV thêm mới " + createdProduct.getCode()
                );
                created++;
            }
        }

        return new ProductImportResult(created, updated, errors);
    }

    @Transactional(readOnly = true)
    public List<StockCardEntryDto> getProductStockCard(Long productId) {
        if (!productRepository.existsById(productId)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy nguyên liệu.");
        }
        return transactionItemRepository.findStockCardByProductId(productId).stream()
                .map(item -> {
                    StockTransaction tx = item.getTransaction();
                    return new StockCardEntryDto(
                            tx.getId(),
                            tx.getCode(),
                            tx.getType().name(),
                            tx.getTxDate(),
                            tx.getShift() != null ? tx.getShift().getName() : null,
                            tx.getBranch() != null ? tx.getBranch().getName() : null,
                            tx.getCreatedBy().getFullName(),
                            tx.getNote(),
                            tx.getStatus().name(),
                            item.getQuantity(),
                            item.getStockDelta(),
                            item.getStockBefore(),
                            item.getStockAfter(),
                            item.getWaiveReturn(),
                            tx.getCreatedAt()
                    );
                })
                .toList();
    }

    public Product findById(Long id) {
        return productRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy nguyên liệu ID " + id));
    }

    private Map<Long, StockTransactionItemRepository.ProductStockAggregate> buildMovementMap() {
        Map<Long, StockTransactionItemRepository.ProductStockAggregate> map = new HashMap<>();
        for (StockTransactionItemRepository.ProductStockAggregate agg : transactionItemRepository.summarizePostedStockMovements()) {
            map.put(agg.getProductId(), agg);
        }
        return map;
    }

    @Transactional(readOnly = true)
    public List<BarStockMonthlyResponse> getBarStockMonthly(YearMonth month) {
        YearMonth targetMonth = month != null ? month : YearMonth.now();
        LocalDate monthStart = targetMonth.atDay(1);
        LocalDate monthEnd = targetMonth.atEndOfMonth();

        YearMonth prevMonth = targetMonth.minusMonths(1);
        LocalDate prevStart = prevMonth.atDay(1);
        LocalDate prevEnd = prevMonth.atEndOfMonth();

        List<StockTransaction> stockOutUpToEnd = transactionRepository.searchTransactions(
                null, monthEnd, TransactionType.STOCK_OUT, null, null, null, TransactionStatus.POSTED
        );
        List<StockTransaction> wasteOutUpToEnd = transactionRepository.searchTransactions(
                null, monthEnd, TransactionType.WASTE_OUT, null, null, null, TransactionStatus.POSTED
        );
        List<DailySalesLog> salesUpToEnd = dailySalesLogRepository.findUpToDate(monthEnd);

        Map<Long, List<MenuItemRecipe>> recipesByMenuItem = new HashMap<>();
        for (MenuItemRecipe recipe : menuItemRecipeRepository.findAll()) {
            recipesByMenuItem.computeIfAbsent(recipe.getMenuItem().getId(), k -> new ArrayList<>()).add(recipe);
        }

        Map<Long, BigDecimal> openingInMap = new HashMap<>();
        Map<Long, BigDecimal> monthlyInMap = new HashMap<>();
        Map<Long, BigDecimal> prevMonthInMap = new HashMap<>();
        Map<Long, BigDecimal> cumulativeInMap = new HashMap<>();

        for (StockTransaction tx : stockOutUpToEnd) {
            LocalDate d = tx.getTxDate();
            for (StockTransactionItem item : tx.getItems()) {
                Long pid = item.getProduct().getId();
                BigDecimal qty = item.getQuantity();
                cumulativeInMap.merge(pid, qty, BigDecimal::add);
                if (d.isBefore(monthStart)) {
                    openingInMap.merge(pid, qty, BigDecimal::add);
                } else {
                    monthlyInMap.merge(pid, qty, BigDecimal::add);
                }
                if (!d.isBefore(prevStart) && !d.isAfter(prevEnd)) {
                    prevMonthInMap.merge(pid, qty, BigDecimal::add);
                }
            }
        }

        Map<Long, BigDecimal> openingWasteMap = new HashMap<>();
        Map<Long, BigDecimal> monthlyWasteMap = new HashMap<>();
        for (StockTransaction tx : wasteOutUpToEnd) {
            LocalDate d = tx.getTxDate();
            for (StockTransactionItem item : tx.getItems()) {
                Long pid = item.getProduct().getId();
                BigDecimal qty = item.getQuantity();
                if (d.isBefore(monthStart)) {
                    openingWasteMap.merge(pid, qty, BigDecimal::add);
                } else {
                    monthlyWasteMap.merge(pid, qty, BigDecimal::add);
                }
            }
        }

        Map<Long, BigDecimal> openingSoldBaseMap = new HashMap<>();
        Map<Long, BigDecimal> monthlySoldBaseMap = new HashMap<>();
        for (DailySalesLog log : salesUpToEnd) {
            boolean beforeMonth = log.getSalesDate().isBefore(monthStart);
            for (DailySalesItem item : log.getItems()) {
                if (item.getSoldQty() == null || item.getSoldQty() <= 0) continue;
                List<MenuItemRecipe> recipes = recipesByMenuItem.getOrDefault(item.getMenuItem().getId(), List.of());
                for (MenuItemRecipe recipe : recipes) {
                    Long pid = recipe.getProduct().getId();
                    BigDecimal consumedBase = recipe.getQuantityPerUnit()
                            .multiply(BigDecimal.valueOf(item.getSoldQty()));
                    if (beforeMonth) {
                        openingSoldBaseMap.merge(pid, consumedBase, BigDecimal::add);
                    } else {
                        monthlySoldBaseMap.merge(pid, consumedBase, BigDecimal::add);
                    }
                }
            }
        }

        return productRepository.findByIsActiveTrueOrderByCodeAsc().stream()
                .map(p -> {
                    BigDecimal rate = p.getConversionRate() != null && p.getConversionRate().compareTo(BigDecimal.ZERO) > 0
                            ? p.getConversionRate()
                            : BigDecimal.ONE;

                    BigDecimal openingIn = openingInMap.getOrDefault(p.getId(), BigDecimal.ZERO);
                    BigDecimal openingWaste = openingWasteMap.getOrDefault(p.getId(), BigDecimal.ZERO);
                    BigDecimal openingSoldBase = openingSoldBaseMap.getOrDefault(p.getId(), BigDecimal.ZERO);
                    BigDecimal openingSoldWarehouse = openingSoldBase.divide(rate, 4, RoundingMode.HALF_UP);
                    BigDecimal openingBarStock = openingIn.subtract(openingSoldWarehouse).subtract(openingWaste);

                    BigDecimal monthlyIn = monthlyInMap.getOrDefault(p.getId(), BigDecimal.ZERO);
                    BigDecimal monthlyWaste = monthlyWasteMap.getOrDefault(p.getId(), BigDecimal.ZERO);
                    BigDecimal monthlySoldBase = monthlySoldBaseMap.getOrDefault(p.getId(), BigDecimal.ZERO);
                    BigDecimal monthlySoldWarehouse = monthlySoldBase.divide(rate, 4, RoundingMode.HALF_UP);
                    BigDecimal closingBarStock = openingBarStock
                            .add(monthlyIn)
                            .subtract(monthlySoldWarehouse)
                            .subtract(monthlyWaste);

                    return new BarStockMonthlyResponse(
                            p.getId(),
                            p.getCode(),
                            p.getName(),
                            p.getUnit(),
                            p.getBaseUnit(),
                            p.getConversionRate(),
                            p.getCurrentStock() != null ? p.getCurrentStock() : BigDecimal.ZERO,
                            p.getBarStock() != null ? p.getBarStock() : BigDecimal.ZERO,
                            monthlyIn,
                            prevMonthInMap.getOrDefault(p.getId(), BigDecimal.ZERO),
                            cumulativeInMap.getOrDefault(p.getId(), BigDecimal.ZERO),
                            monthlyWaste,
                            openingBarStock,
                            monthlySoldWarehouse,
                            closingBarStock
                    );
                })
                .toList();
    }

    private ProductResponse toResponse(Product p, StockTransactionItemRepository.ProductStockAggregate agg) {
        BigDecimal totalIn = agg != null && agg.getTotalIn() != null ? agg.getTotalIn() : BigDecimal.ZERO;
        BigDecimal totalOut = agg != null && agg.getTotalOut() != null ? agg.getTotalOut() : BigDecimal.ZERO;
        BigDecimal current = p.getCurrentStock() != null ? p.getCurrentStock() : BigDecimal.ZERO;
        BigDecimal min = p.getMinStock() != null ? p.getMinStock() : BigDecimal.ZERO;

        String stockStatus;
        if (current.compareTo(BigDecimal.ZERO) <= 0) {
            stockStatus = "OUT_OF_STOCK";
        } else if (current.compareTo(min) <= 0) {
            stockStatus = "LOW_STOCK";
        } else {
            stockStatus = "IN_STOCK";
        }

        BigDecimal suggestedOrderQty = BigDecimal.ZERO;
        if (!"IN_STOCK".equals(stockStatus)) {
            BigDecimal target = min.compareTo(BigDecimal.ZERO) > 0
                    ? min.multiply(BigDecimal.valueOf(2))
                    : BigDecimal.ONE;
            suggestedOrderQty = target.subtract(current).max(BigDecimal.ONE);
        }

        return new ProductResponse(
                p.getId(),
                p.getCode(),
                p.getName(),
                p.getUnit(),
                p.getBaseUnit(),
                p.getConversionRate(),
                p.getAllowableVariance(),
                p.getVarianceUnit(),
                min,
                current,
                p.getBarStock() != null ? p.getBarStock() : BigDecimal.ZERO,
                p.getIsActive(),
                totalIn,
                totalOut,
                stockStatus,
                suggestedOrderQty,
                p.getCreatedAt(),
                p.getUpdatedAt()
        );
    }

    private Map<String, Object> snapshotOf(Product p) {
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("id", p.getId());
        snap.put("code", p.getCode());
        snap.put("name", p.getName());
        snap.put("unit", p.getUnit());
        snap.put("baseUnit", p.getBaseUnit());
        snap.put("conversionRate", p.getConversionRate());
        snap.put("allowableVariance", p.getAllowableVariance());
        snap.put("varianceUnit", p.getVarianceUnit());
        snap.put("minStock", p.getMinStock());
        snap.put("currentStock", p.getCurrentStock());
        snap.put("isActive", p.getIsActive());
        return snap;
    }

    private String blankToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
