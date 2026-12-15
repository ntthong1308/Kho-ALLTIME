package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.config.ApiException;
import com.example.khoquancaphebe.config.JwtService;
import com.example.khoquancaphebe.dto.auth.AuthResponse;
import com.example.khoquancaphebe.dto.auth.LoginRequest;
import com.example.khoquancaphebe.dto.auth.RegisterRequest;
import com.example.khoquancaphebe.dto.auth.UserSummaryDto;
import com.example.khoquancaphebe.entity.User;
import com.example.khoquancaphebe.entity.UserRole;
import com.example.khoquancaphebe.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final LoginAttemptService loginAttemptService;

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        String username = request.username().trim();
        loginAttemptService.checkNotBlocked(username);

        User user = userRepository.findByUsernameIgnoreCase(username).orElse(null);
        if (user == null) {
            loginAttemptService.recordFailure(username);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Sai tên đăng nhập hoặc mật khẩu.");
        }

        if (!Boolean.TRUE.equals(user.getIsActive())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Tài khoản đã bị khóa.");
        }

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            loginAttemptService.recordFailure(username);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Sai tên đăng nhập hoặc mật khẩu.");
        }

        loginAttemptService.recordSuccess(username);
        String token = jwtService.generateToken(user);
        return new AuthResponse(token, UserSummaryDto.from(user));
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String username = request.username().trim();
        if (userRepository.existsByUsernameIgnoreCase(username)) {
            throw new ApiException(HttpStatus.CONFLICT, "Tên đăng nhập đã tồn tại.");
        }

        User user = User.builder()
                .fullName(request.fullName().trim())
                .username(username)
                .passwordHash(passwordEncoder.encode(request.password()))
                .role(UserRole.STAFF)
                .isActive(true)
                .build();

        User saved = userRepository.save(user);
        String token = jwtService.generateToken(saved);
        return new AuthResponse(token, UserSummaryDto.from(saved));
    }

    @Transactional(readOnly = true)
    public User getCurrentUserEntity() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Chưa đăng nhập.");
        }
        return userRepository.findByUsernameIgnoreCase(authentication.getName())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Tài khoản không tồn tại."));
    }

    @Transactional(readOnly = true)
    public UserSummaryDto getCurrentUserSummary() {
        return UserSummaryDto.from(getCurrentUserEntity());
    }
}
