package com.example.khoquancaphebe.controller;

import com.example.khoquancaphebe.config.ApiException;
import com.example.khoquancaphebe.dto.product.ProductResponse;
import com.example.khoquancaphebe.service.DiscordAlertService;
import com.example.khoquancaphebe.service.ProductService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/internal")
@RequiredArgsConstructor
public class InternalBotController {

    private final ProductService productService;
    private final DiscordAlertService discordAlertService;

    @Value("${app.discord.bot-secret:}")
    private String botSecret;

    @GetMapping("/low-stock")
    public ResponseEntity<List<ProductResponse>> getLowStockForBot(
            @RequestHeader(value = "X-Bot-Secret", required = false) String providedSecret
    ) {
        verifySecret(providedSecret);
        return ResponseEntity.ok(productService.getOrderSuggestions());
    }

    @GetMapping("/pending-alerts")
    public ResponseEntity<List<Map<String, Object>>> getPendingAlerts(
            @RequestHeader(value = "X-Bot-Secret", required = false) String providedSecret
    ) {
        verifySecret(providedSecret);
        return ResponseEntity.ok(discordAlertService.drainPendingAlerts());
    }

    private void verifySecret(String providedSecret) {
        if (botSecret == null || botSecret.isBlank() || providedSecret == null) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Truy cập nội bộ không hợp lệ.");
        }
        boolean matched = MessageDigest.isEqual(
                botSecret.trim().getBytes(StandardCharsets.UTF_8),
                providedSecret.trim().getBytes(StandardCharsets.UTF_8)
        );
        if (!matched) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Truy cập nội bộ không hợp lệ.");
        }
    }
}
