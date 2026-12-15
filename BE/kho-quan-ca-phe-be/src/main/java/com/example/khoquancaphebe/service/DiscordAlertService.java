package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.config.ApiException;
import com.example.khoquancaphebe.dto.product.ProductResponse;
import com.example.khoquancaphebe.entity.Product;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.text.DecimalFormat;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class DiscordAlertService {

    private final ProductService productService;
    private final ObjectMapper objectMapper;

    @Value("${app.discord.webhook-url:}")
    private String webhookUrl;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(8))
            .build();

    @Scheduled(cron = "0 0 8,21 * * *", zone = "Asia/Ho_Chi_Minh")
    public void scheduledInventoryCheck() {
        if (webhookUrl == null || webhookUrl.isBlank()) {
            return;
        }
        sendSummaryReport(false);
    }

    public String sendSummaryReport(boolean manualTrigger) {
        if (webhookUrl == null || webhookUrl.isBlank()) {
            if (manualTrigger) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        "Chưa cấu hình APP_DISCORD_WEBHOOK_URL trên server."
                );
            }
            return "Chưa cấu hình Webhook.";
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
        for (ProductResponse p : suggestions) {
            String icon = "OUT_OF_STOCK".equals(p.stockStatus()) ? "🔴 **HẾT HÀNG**" : "🟡 **SẮP HẾT**";
            sb.append(String.format(
                    "%s • `%s` **%s**: Còn **%s %s** (Tối thiểu: %s) → Gợi ý nhập: **+%s %s**\n",
                    icon,
                    p.code(),
                    p.name(),
                    fmt(p.currentStock()),
                    p.unit(),
                    fmt(p.minStock()),
                    fmt(p.suggestedOrderQty()),
                    p.unit()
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
        if (webhookUrl == null || webhookUrl.isBlank() || affectedProducts == null || affectedProducts.isEmpty()) {
            return;
        }
        try {
            StringBuilder sb = new StringBuilder();
            sb.append("Sau phiếu **").append(txCode).append("**, các nguyên liệu sau đã chạm ngưỡng cần nhập:\n\n");
            for (Product p : affectedProducts) {
                BigDecimal current = p.getCurrentStock() != null ? p.getCurrentStock() : BigDecimal.ZERO;
                BigDecimal min = p.getMinStock() != null ? p.getMinStock() : BigDecimal.ZERO;
                String icon = current.compareTo(BigDecimal.ZERO) <= 0 ? "🔴 **HẾT HÀNG**" : "🟡 **SẮP HẾT**";
                sb.append(String.format(
                        "%s • `%s` **%s**: Còn **%s %s** (Định mức tối thiểu: %s %s)\n",
                        icon, p.getCode(), p.getName(), fmt(current), p.getUnit(), fmt(min), p.getUnit()
                ));
            }
            postToDiscord("⚠️ CẢNH BÁO TỨC THÌ — KHO ALL TIME", sb.toString(), 15105570);
        } catch (Exception ex) {
            log.warn("Không thể gửi cảnh báo Discord cho phiếu {}: {}", txCode, ex.getMessage());
        }
    }

    private void postToDiscord(String title, String description, int color) {
        try {
            String safeDesc = description.length() > 3800 ? description.substring(0, 3800) + "\n..." : description;
            Map<String, Object> embed = new LinkedHashMap<>();
            embed.put("title", title);
            embed.put("description", safeDesc);
            embed.put("color", color);

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("username", "KHO ALL TIME Bot");
            payload.put("embeds", List.of(embed));

            String json = objectMapper.writeValueAsString(payload);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(webhookUrl.trim()))
                    .timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("Discord Webhook trả về HTTP {}: {}", response.statusCode(), response.body());
            }
        } catch (Exception ex) {
            log.warn("Lỗi gửi Discord Webhook: {}", ex.getMessage());
        }
    }

    private String fmt(BigDecimal val) {
        if (val == null) return "0";
        return new DecimalFormat("#,##0.###").format(val);
    }
}
