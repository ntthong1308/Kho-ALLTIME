package com.example.khoquancaphebe.repository;

import com.example.khoquancaphebe.entity.MenuItemRecipe;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MenuItemRecipeRepository extends JpaRepository<MenuItemRecipe, Long> {
    List<MenuItemRecipe> findByMenuItemId(Long menuItemId);
    boolean existsByProductId(Long productId);
}
