package com.example.khoquancaphebe.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(
        name = "daily_sales_items",
        uniqueConstraints = @UniqueConstraint(columnNames = {"sales_log_id", "menu_item_id"})
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DailySalesItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sales_log_id", nullable = false)
    private DailySalesLog salesLog;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "menu_item_id", nullable = false)
    private MenuItem menuItem;

    @Column(name = "sold_qty", nullable = false)
    @Builder.Default
    private Integer soldQty = 0;
}
