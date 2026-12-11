package com.example.khoquancaphebe.controller;

import com.example.khoquancaphebe.dto.auth.AuthResponse;
import com.example.khoquancaphebe.dto.auth.LoginRequest;
import com.example.khoquancaphebe.dto.auth.RegisterRequest;
import com.example.khoquancaphebe.dto.auth.UserSummaryDto;
import com.example.khoquancaphebe.service.AuthService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(authService.login(request));
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @GetMapping("/me")
    public ResponseEntity<UserSummaryDto> me() {
        return ResponseEntity.ok(authService.getCurrentUserSummary());
    }
}
