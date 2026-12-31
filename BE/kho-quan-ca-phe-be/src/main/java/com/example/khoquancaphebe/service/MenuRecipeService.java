package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.config.ApiException;
import com.example.khoquancaphebe.dto.menu.MenuDtos.*;
import com.example.khoquancaphebe.entity.*;
import com.example.khoquancaphebe.repository.DailySalesItemRepository;
import com.example.khoquancaphebe.repository.MenuItemRepository;
import com.example.khoquancaphebe.repository.ProductRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
@RequiredArgsConstructor
public class MenuRecipeService {

    private final MenuItemRepository menuItemRepository;
    private final ProductRepository productRepository;
    private final DailySalesItemRepository dailySalesItemRepository;
    private final AuthService authService;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    @Cacheable("menu_items")
    public List<MenuItemResponse> listMenuItems() {
        return menuItemRepository.findAllByOrderByCodeAsc().stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    @CacheEvict(value = "menu_items", allEntries = true)
    public MenuItemResponse createMenuItem(CreateMenuItemRequest req) {
        String code = req.code() == null || req.code().isBlank()
                ? generateMenuCode()
                : req.code().trim().toUpperCase(Locale.ROOT);

        if (menuItemRepository.existsByCodeIgnoreCase(code)) {
            throw new ApiException(HttpStatus.CONFLICT, "Mã món " + code + " đã tồn tại.");
        }

        MenuItem item = MenuItem.builder()
                .code(code)
                .name(req.name().trim())
                .category(req.category() != null && !req.category().isBlank() ? req.category().trim() : null)
                .isActive(true)
                .build();

        MenuItem saved = menuItemRepository.save(item);
        return toResponse(saved);
    }

    @Transactional
    @CacheEvict(value = "menu_items", allEntries = true)
    public MenuItemResponse updateMenuItem(Long id, UpdateMenuItemRequest req) {
        MenuItem item = menuItemRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy món bán."));
        item.setName(req.name().trim());
        item.setCategory(req.category() != null && !req.category().isBlank() ? req.category().trim() : null);
        return toResponse(menuItemRepository.save(item));
    }

    @Transactional
    @CacheEvict(value = "menu_items", allEntries = true)
    public void deleteMenuItem(Long id) {
        MenuItem item = menuItemRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy món bán."));
        dailySalesItemRepository.deleteByMenuItemId(id);
        menuItemRepository.delete(item);
    }

    @Transactional
    @CacheEvict(value = "menu_items", allEntries = true)
    public MenuItemResponse duplicateMenuItem(Long id) {
        MenuItem source = menuItemRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy món bán."));

        MenuItem copy = MenuItem.builder()
                .code(generateMenuCode())
                .name(source.getName() + " (Bản sao)")
                .category(source.getCategory())
                .isActive(true)
                .build();

        List<MenuItemRecipe> copiedRecipes = new ArrayList<>();
        for (MenuItemRecipe r : source.getRecipes()) {
            copiedRecipes.add(MenuItemRecipe.builder()
                    .menuItem(copy)
                    .product(r.getProduct())
                    .quantityPerUnit(r.getQuantityPerUnit())
                    .recipeUnit(r.getRecipeUnit())
                    .note(r.getNote())
                    .build());
        }
        copy.setRecipes(copiedRecipes);
        MenuItem saved = menuItemRepository.save(copy);
        return toResponse(saved);
    }

    @Transactional
    @CacheEvict(value = "menu_items", allEntries = true)
    public MenuItemResponse saveRecipes(Long menuItemId, SaveRecipesRequest req) {
        MenuItem menuItem = menuItemRepository.findById(menuItemId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy món bán."));

        User actor = authService.getCurrentUserEntity();
        Set<Long> seenProducts = new HashSet<>();
        for (RecipeLineRequest line : req.items()) {
            if (!seenProducts.add(line.productId())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Mỗi nguyên liệu chỉ xuất hiện 1 dòng trong công thức.");
            }
        }

        menuItem.getRecipes().clear();
        menuItemRepository.flush();

        for (RecipeLineRequest line : req.items()) {
            Product product = productRepository.findById(line.productId())
                    .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Không tìm thấy nguyên liệu ID " + line.productId()));

            // Sync conversion_rate back to products if changed
            if (product.getConversionRate().compareTo(line.conversionRate()) != 0) {
                Map<String, Object> oldData = Map.of("conversionRate", product.getConversionRate());
                product.setConversionRate(line.conversionRate());
                productRepository.save(product);
                auditLogService.log(
                        AuditEntityType.PRODUCT,
                        String.valueOf(product.getId()),
                        AuditAction.CONVERSION_UPDATE,
                        actor,
                        oldData,
                        Map.of("conversionRate", product.getConversionRate()),
                        "Đồng bộ quy đổi từ công thức món " + menuItem.getName()
                );
            }

            menuItem.getRecipes().add(MenuItemRecipe.builder()
                    .menuItem(menuItem)
                    .product(product)
                    .quantityPerUnit(line.quantityPerUnit())
                    .recipeUnit(line.recipeUnit().trim())
                    .note(line.note() != null && !line.note().isBlank() ? line.note().trim() : null)
                    .build());
        }

        MenuItem saved = menuItemRepository.save(menuItem);
        auditLogService.log(
                AuditEntityType.RECIPE,
                String.valueOf(saved.getId()),
                AuditAction.UPDATE,
                actor,
                null,
                Map.of("menuItem", saved.getName(), "recipeCount", saved.getRecipes().size()),
                "Cập nhật công thức món " + saved.getName()
        );

        return toResponse(saved);
    }

    private String generateMenuCode() {
        String code;
        do {
            code = "M-" + UUID.randomUUID().toString().substring(0, 4).toUpperCase(Locale.ROOT);
        } while (menuItemRepository.existsByCodeIgnoreCase(code));
        return code;
    }

    private MenuItemResponse toResponse(MenuItem item) {
        List<RecipeLineResponse> recipeDtos = item.getRecipes().stream()
                .map(r -> {
                    Product p = r.getProduct();
                    return new RecipeLineResponse(
                            r.getId(),
                            p.getId(),
                            p.getCode(),
                            p.getName(),
                            p.getUnit(),
                            p.getBaseUnit() != null ? p.getBaseUnit() : p.getUnit(),
                            p.getConversionRate(),
                            r.getQuantityPerUnit(),
                            r.getRecipeUnit(),
                            r.getNote()
                    );
                })
                .toList();

        return new MenuItemResponse(
                item.getId(),
                item.getCode(),
                item.getName(),
                item.getCategory(),
                item.getIsActive(),
                recipeDtos
        );
    }
}
