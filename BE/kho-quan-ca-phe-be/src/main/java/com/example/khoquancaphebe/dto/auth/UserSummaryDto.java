package com.example.khoquancaphebe.dto.auth;

import com.example.khoquancaphebe.entity.User;
import com.example.khoquancaphebe.entity.UserRole;

import java.time.LocalDateTime;

public record UserSummaryDto(
        Long id,
        String fullName,
        String username,
        UserRole role,
        Boolean isActive,
        LocalDateTime createdAt
) {
    public static UserSummaryDto from(User user) {
        return new UserSummaryDto(
                user.getId(),
                user.getFullName(),
                user.getUsername(),
                user.getRole(),
                user.getIsActive(),
                user.getCreatedAt()
        );
    }
}
