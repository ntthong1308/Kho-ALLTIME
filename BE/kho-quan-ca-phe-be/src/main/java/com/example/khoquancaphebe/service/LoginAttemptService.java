package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.config.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class LoginAttemptService {

    private static final int MAX_ATTEMPTS = 5;
    private static final Duration LOCK_DURATION = Duration.ofMinutes(15);

    private static class AttemptState {
        int failures;
        Instant lockedUntil;
    }

    private final Map<String, AttemptState> attempts = new ConcurrentHashMap<>();

    public void checkNotBlocked(String username) {
        if (username == null) return;
        String key = username.trim().toLowerCase();
        AttemptState state = attempts.get(key);
        if (state != null && state.lockedUntil != null) {
            Instant now = Instant.now();
            if (now.isBefore(state.lockedUntil)) {
                long mins = Math.max(1, Duration.between(now, state.lockedUntil).toMinutes() + 1);
                throw new ApiException(
                        HttpStatus.TOO_MANY_REQUESTS,
                        "Tài khoản tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau " + mins + " phút."
                );
            }
            attempts.remove(key);
        }
    }

    public void recordFailure(String username) {
        if (username == null) return;
        String key = username.trim().toLowerCase();
        attempts.compute(key, (k, existing) -> {
            AttemptState state = existing != null ? existing : new AttemptState();
            state.failures++;
            if (state.failures >= MAX_ATTEMPTS) {
                state.lockedUntil = Instant.now().plus(LOCK_DURATION);
            }
            return state;
        });
    }

    public void recordSuccess(String username) {
        if (username == null) return;
        attempts.remove(username.trim().toLowerCase());
    }

    private final Map<String, AttemptState> registerAttempts = new ConcurrentHashMap<>();

    public void checkAndRecordRegisterAttempt(String clientKey) {
        if (clientKey == null || clientKey.isBlank()) return;
        String key = clientKey.trim();
        Instant now = Instant.now();
        registerAttempts.compute(key, (k, existing) -> {
            AttemptState state = existing;
            if (state == null || (state.lockedUntil != null && !now.isBefore(state.lockedUntil))) {
                state = new AttemptState();
            }
            if (state.lockedUntil != null && now.isBefore(state.lockedUntil)) {
                long mins = Math.max(1, Duration.between(now, state.lockedUntil).toMinutes() + 1);
                throw new ApiException(
                        HttpStatus.TOO_MANY_REQUESTS,
                        "Bạn đã thao tác đăng ký quá nhiều lần. Vui lòng thử lại sau " + mins + " phút."
                );
            }
            state.failures++;
            if (state.failures > MAX_ATTEMPTS) {
                state.lockedUntil = now.plus(LOCK_DURATION);
                throw new ApiException(
                        HttpStatus.TOO_MANY_REQUESTS,
                        "Bạn đã thao tác đăng ký quá nhiều lần. Vui lòng thử lại sau 15 phút."
                );
            }
            return state;
        });
    }
}
