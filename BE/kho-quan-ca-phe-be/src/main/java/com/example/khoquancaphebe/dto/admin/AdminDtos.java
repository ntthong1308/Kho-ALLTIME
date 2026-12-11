package com.example.khoquancaphebe.dto.admin;

import com.example.khoquancaphebe.entity.UserRole;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class AdminDtos {

    public record CreateUserRequest(
            @NotBlank(message = "Vui lòng nhập họ tên")
            @Size(max = 100)
            String fullName,
            @NotBlank(message = "Vui lòng nhập tên đăng nhập")
            @Size(min = 3, max = 50)
            String username,
            @NotBlank(message = "Vui lòng nhập mật khẩu")
            @Size(min = 6, max = 100)
            String password,
            @NotNull(message = "Vui lòng chọn vai trò")
            UserRole role
    ) {
    }

    public record UpdateUserRequest(
            @NotBlank(message = "Vui lòng nhập họ tên")
            @Size(max = 100)
            String fullName,
            @NotNull(message = "Vui lòng chọn vai trò")
            UserRole role,
            @NotNull Boolean isActive,
            @Size(min = 6, max = 100, message = "Mật khẩu mới tối thiểu 6 ký tự")
            String newPassword
    ) {
    }

    public record ShiftRequest(
            @NotBlank(message = "Vui lòng nhập tên ca làm việc")
            @Size(max = 50)
            String name,
            Boolean isActive
    ) {
    }

    public record BranchRequest(
            @NotBlank(message = "Vui lòng nhập tên chi nhánh")
            @Size(max = 100)
            String name,
            String note,
            Boolean isActive
    ) {
    }

    public record AuditLogDto(
            Long id,
            String entityType,
            String entityId,
            String action,
            String actorName,
            String oldData,
            String newData,
            String reason,
            java.time.LocalDateTime createdAt
    ) {
    }
}
