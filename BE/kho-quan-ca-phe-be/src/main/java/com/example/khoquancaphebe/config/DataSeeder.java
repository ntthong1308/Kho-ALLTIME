package com.example.khoquancaphebe.config;

import com.example.khoquancaphebe.entity.User;
import com.example.khoquancaphebe.entity.UserRole;
import com.example.khoquancaphebe.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
@RequiredArgsConstructor
public class DataSeeder implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) {
        if (userRepository.count() == 0) {
            String defaultHash = passwordEncoder.encode("123456");
            userRepository.saveAll(List.of(
                    User.builder()
                            .fullName("Chủ quán (Admin)")
                            .username("admin")
                            .passwordHash(defaultHash)
                            .role(UserRole.ADMIN)
                            .isActive(true)
                            .build(),
                    User.builder()
                            .fullName("Thông")
                            .username("thong")
                            .passwordHash(defaultHash)
                            .role(UserRole.STAFF)
                            .isActive(true)
                            .build(),
                    User.builder()
                            .fullName("Tú")
                            .username("tu")
                            .passwordHash(defaultHash)
                            .role(UserRole.STAFF)
                            .isActive(true)
                            .build(),
                    User.builder()
                            .fullName("Quân")
                            .username("quan")
                            .passwordHash(defaultHash)
                            .role(UserRole.STAFF)
                            .isActive(true)
                            .build(),
                    User.builder()
                            .fullName("Khang")
                            .username("khang")
                            .passwordHash(defaultHash)
                            .role(UserRole.STAFF)
                            .isActive(true)
                            .build()
            ));
        }
    }
}
