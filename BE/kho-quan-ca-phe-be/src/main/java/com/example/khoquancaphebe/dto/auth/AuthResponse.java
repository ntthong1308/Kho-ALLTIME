package com.example.khoquancaphebe.dto.auth;

public record AuthResponse(
        String token,
        UserSummaryDto user
) {
}
