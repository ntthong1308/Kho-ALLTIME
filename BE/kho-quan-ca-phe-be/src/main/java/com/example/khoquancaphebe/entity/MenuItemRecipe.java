package com.example.khoquancaphebe.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;

@Entity
@Table(
        name = "menu_item_recipes",
        uniqueConstraints = @UniqueConstraint(columnNames = {"menu_item_id", "product_id"})
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MenuItemRecipe {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "menu_item_id", nullable = false)
    private MenuItem menuItem;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(name = "quantity_per_unit", nullable = false, precision = 12, scale = 3)
    private BigDecimal quantityPerUnit;

    @Column(name = "recipe_unit", nullable = false, length = 30)
    private String recipeUnit;

    @Column(length = 255)
    private String note;
}
