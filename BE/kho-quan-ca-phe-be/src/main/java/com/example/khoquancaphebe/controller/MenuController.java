package com.example.khoquancaphebe.controller;

import com.example.khoquancaphebe.dto.menu.MenuDtos.*;
import com.example.khoquancaphebe.service.MenuRecipeService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/menu-items")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class MenuController {

    private final MenuRecipeService menuRecipeService;

    @GetMapping
    public ResponseEntity<List<MenuItemResponse>> listMenuItems() {
        return ResponseEntity.ok(menuRecipeService.listMenuItems());
    }

    @PostMapping
    public ResponseEntity<MenuItemResponse> createMenuItem(@Valid @RequestBody CreateMenuItemRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(menuRecipeService.createMenuItem(request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<MenuItemResponse> updateMenuItem(
            @PathVariable Long id,
            @Valid @RequestBody UpdateMenuItemRequest request
    ) {
        return ResponseEntity.ok(menuRecipeService.updateMenuItem(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteMenuItem(@PathVariable Long id) {
        menuRecipeService.deleteMenuItem(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/duplicate")
    public ResponseEntity<MenuItemResponse> duplicateMenuItem(@PathVariable Long id) {
        return ResponseEntity.status(HttpStatus.CREATED).body(menuRecipeService.duplicateMenuItem(id));
    }

    @PutMapping("/{id}/recipes")
    public ResponseEntity<MenuItemResponse> saveRecipes(
            @PathVariable Long id,
            @Valid @RequestBody SaveRecipesRequest request
    ) {
        return ResponseEntity.ok(menuRecipeService.saveRecipes(id, request));
    }
}
