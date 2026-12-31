package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.config.ApiException;
import com.example.khoquancaphebe.dto.product.ProductResponse;
import com.example.khoquancaphebe.entity.Product;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.text.DecimalFormat;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;

@Service
@RequiredArgsConstructor
@Slf4j
public class DiscordAlertService {

    private final ProductService productService;
    private final ObjectMapper objectMapper;

    @Value("${app.discord.bot-secret:}")
    private String botSecret;

    private final Queue<Map<String, Object>> pendingAlerts = new ConcurrentLinkedQueue<>();

    public String sendSummaryReport(boolean manualTrigger) {
        if (botSecret == null || botSecret.isBlank()) {
            if (manualTrigger) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        "Chưa cấu hình APP_DISCORD_BOT_SECRET trên server."
                );
            }
            return "Chưa cấu hình Discord bot.";
        }

        List<ProductResponse> suggestions = productService.getOrderSuggestions();
        if (suggestions.isEmpty()) {
            if (manualTrigger) {
                postToDiscord(
                        "✅ KHO ALL TIME — Tình trạng tồn kho an toàn",
                        "Tất cả nguyên liệu trong Kho tổng đều đang cao hơn định mức tối thiểu.",
                        3066993
                );
                return "Đã gửi thông báo trạng thái an toàn lên Discord!";
            }
            return "Tất cả mặt hàng đang an toàn.";
        }

        StringBuilder sb = new StringBuilder();
        List<ProductResponse> outOfStock = suggestions.stream()
                .filter(p -> "OUT_OF_STOCK".equals(p.stockStatus()))
                .toList();
        List<ProductResponse> lowStock = suggestions.stream()
                .filter(p -> !"OUT_OF_STOCK".equals(p.stockStatus()))
                .toList();

        for (ProductResponse p : outOfStock) {
            sb.append(String.format(
                    "🔴 **HẾT HÀNG** • `%s` **%s**: Còn **%s %s** (Tối thiểu: %s)\n",
                    p.code(),
                    p.name(),
                    fmt(p.currentStock()),
                    p.unit(),
                    fmt(p.minStock())
            ));
        }

        if (!outOfStock.isEmpty() && !lowStock.isEmpty()) {
            sb.append("\n");
        }

        for (ProductResponse p : lowStock) {
            sb.append(String.format(
                    "🟡 **SẮP HẾT** • `%s` **%s**: Còn **%s %s** (Tối thiểu: %s)\n",
                    p.code(),
                    p.name(),
                    fmt(p.currentStock()),
                    p.unit(),
                    fmt(p.minStock())
            ));
        }

        postToDiscord(
                "📦 CẢNH BÁO TỒN KHO — KHO ALL TIME (" + suggestions.size() + " mặt hàng)",
                sb.toString(),
                15158332
        );
        return "Đã gửi cảnh báo " + suggestions.size() + " mặt hàng lên Discord!";
    }

    @Async
    public void notifyLowStockItemsAsync(String txCode, List<Product> affectedProducts) {
        if (botSecret == null || botSecret.isBlank() || affectedProducts == null || affectedProducts.isEmpty()) {
            return;
        }
        try {
            StringBuilder sb = new StringBuilder();
            sb.append("Sau phiếu **").append(txCode).append("**, các nguyên liệu sau đã chạm ngưỡng cần nhập:\n\n");
            List<Product> outProducts = affectedProducts.stream()
                    .filter(p -> (p.getCurrentStock() != null ? p.getCurrentStock() : BigDecimal.ZERO)
                            .compareTo(BigDecimal.ZERO) <= 0)
                    .toList();
            List<Product> lowProducts = affectedProducts.stream()
                    .filter(p -> (p.getCurrentStock() != null ? p.getCurrentStock() : BigDecimal.ZERO)
                            .compareTo(BigDecimal.ZERO) > 0)
                    .toList();

            for (Product p : outProducts) {
                BigDecimal current = p.getCurrentStock() != null ? p.getCurrentStock() : BigDecimal.ZERO;
                BigDecimal min = p.getMinStock() != null ? p.getMinStock() : BigDecimal.ZERO;
                sb.append(String.format(
                        "🔴 **HẾT HÀNG** • `%s` **%s**: Còn **%s %s** (Định mức tối thiểu: %s %s)\n",
                        p.getCode(), p.getName(), fmt(current), p.getUnit(), fmt(min), p.getUnit()
                ));
            }
            if (!outProducts.isEmpty() && !lowProducts.isEmpty()) {
                sb.append("\n");
            }
            for (Product p : lowProducts) {
                BigDecimal current = p.getCurrentStock() != null ? p.getCurrentStock() : BigDecimal.ZERO;
                BigDecimal min = p.getMinStock() != null ? p.getMinStock() : BigDecimal.ZERO;
                sb.append(String.format(
                        "🟡 **SẮP HẾT** • `%s` **%s**: Còn **%s %s** (Định mức tối thiểu: %s %s)\n",
                        p.getCode(), p.getName(), fmt(current), p.getUnit(), fmt(min), p.getUnit()
                ));
            }
            postToDiscord("⚠️ CẢNH BÁO TỨC THÌ — KHO ALL TIME", sb.toString(), 15105570);
        } catch (Exception ex) {
            log.warn("Không thể gửi cảnh báo Discord cho phiếu {}: {}", txCode, ex.getMessage());
        }
    }

    public List<Map<String, Object>> drainPendingAlerts() {
        List<Map<String, Object>> drained = new ArrayList<>();
        Map<String, Object> item;
        while ((item = pendingAlerts.poll()) != null) {
            drained.add(item);
        }
        return drained;
    }

    private void postToDiscord(String title, String description, int color) {
        String safeDesc = description.length() > 3800 ? description.substring(0, 3800) + "\n..." : description;
        Map<String, Object> alert = new LinkedHashMap<>();
        alert.put("title", title);
        alert.put("description", safeDesc);
        alert.put("color", color);
        pendingAlerts.offer(alert);
    }

    private String fmt(BigDecimal val) {
        if (val == null) return "0";
        return new DecimalFormat("#,##0.###").format(val);
    }
}
