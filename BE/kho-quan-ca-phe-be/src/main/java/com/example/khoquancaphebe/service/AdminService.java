package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.config.ApiException;
import com.example.khoquancaphebe.dto.admin.AdminDtos.*;
import com.example.khoquancaphebe.dto.auth.UserSummaryDto;
import com.example.khoquancaphebe.entity.Branch;
import com.example.khoquancaphebe.entity.Shift;
import com.example.khoquancaphebe.entity.User;
import com.example.khoquancaphebe.repository.BranchRepository;
import com.example.khoquancaphebe.repository.DailySalesLogRepository;
import com.example.khoquancaphebe.repository.ShiftRepository;
import com.example.khoquancaphebe.repository.StockAuditLogRepository;
import com.example.khoquancaphebe.repository.StockTransactionRepository;
import com.example.khoquancaphebe.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class AdminService {

    private final UserRepository userRepository;
    private final ShiftRepository shiftRepository;
    private final BranchRepository branchRepository;
    private final StockTransactionRepository transactionRepository;
    private final StockAuditLogRepository auditLogRepository;
    private final DailySalesLogRepository salesLogRepository;
    private final AuthService authService;
    private final PasswordEncoder passwordEncoder;

    @Transactional(readOnly = true)
    public List<UserSummaryDto> listUsers() {
        return userRepository.findAllByOrderByIdAsc().stream()
                .map(UserSummaryDto::from)
                .toList();
    }

    @Transactional
    @CacheEvict(value = "lookups_staff", allEntries = true)
    public UserSummaryDto createUser(CreateUserRequest req) {
        String username = req.username().trim();
        if (userRepository.existsByUsernameIgnoreCase(username)) {
            throw new ApiException(HttpStatus.CONFLICT, "Tên đăng nhập đã tồn tại.");
        }
        User user = User.builder()
                .fullName(req.fullName().trim())
                .username(username)
                .passwordHash(passwordEncoder.encode(req.password()))
                .role(req.role())
                .isActive(true)
                .build();
        return UserSummaryDto.from(userRepository.save(user));
    }

    @Transactional
    @CacheEvict(value = "lookups_staff", allEntries = true)
    public UserSummaryDto updateUser(Long id, UpdateUserRequest req) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy tài khoản."));
        user.setFullName(req.fullName().trim());
        user.setRole(req.role());
        user.setIsActive(req.isActive());
        if (req.newPassword() != null && !req.newPassword().isBlank()) {
            user.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        }
        return UserSummaryDto.from(userRepository.save(user));
    }

    @Transactional
    @CacheEvict(value = "lookups_staff", allEntries = true)
    public UserSummaryDto toggleUserActive(Long id) {
        User currentUser = authService.getCurrentUserEntity();
        if (currentUser.getId().equals(id)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Không thể tự tắt hoạt động tài khoản đang đăng nhập.");
        }
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy tài khoản."));
        user.setIsActive(!Boolean.TRUE.equals(user.getIsActive()));
        return UserSummaryDto.from(userRepository.save(user));
    }

    @Transactional
    @CacheEvict(value = "lookups_staff", allEntries = true)
    public void deleteUser(Long id) {
        User currentUser = authService.getCurrentUserEntity();
        if (currentUser.getId().equals(id)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Không thể tự xóa tài khoản đang đăng nhập.");
        }
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy tài khoản."));
        if (transactionRepository.existsByCreatedById(id)
                || auditLogRepository.existsByActorId(id)
                || salesLogRepository.existsByCreatedById(id)) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "Tài khoản đã có lịch sử lập phiếu hoặc thao tác hệ thống. Hãy gạt tắt trạng thái hoạt động thay vì xóa để giữ nguyên dữ liệu kiểm kê."
            );
        }
        userRepository.delete(user);
    }

    @Transactional(readOnly = true)
    public List<Shift> listShifts() {
        return shiftRepository.findAllByOrderByIdAsc();
    }

    @Transactional
    @CacheEvict(value = "lookups_shifts", allEntries = true)
    public Shift createShift(ShiftRequest req) {
        String name = req.name().trim();
        if (shiftRepository.findByNameIgnoreCase(name).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, "Ca làm việc đã tồn tại.");
        }
        return shiftRepository.save(Shift.builder()
                .name(name)
                .isActive(req.isActive() == null || req.isActive())
                .build());
    }

    @Transactional
    @CacheEvict(value = "lookups_shifts", allEntries = true)
    public Shift updateShift(Long id, ShiftRequest req) {
        Shift shift = shiftRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy ca làm việc."));
        String name = req.name().trim();
        shiftRepository.findByNameIgnoreCase(name)
                .filter(other -> !other.getId().equals(id))
                .ifPresent(other -> {
                    throw new ApiException(HttpStatus.CONFLICT, "Tên ca làm việc đã tồn tại.");
                });
        shift.setName(name);
        if (req.isActive() != null) {
            shift.setIsActive(req.isActive());
        }
        return shiftRepository.save(shift);
    }

    @Transactional(readOnly = true)
    public List<Branch> listBranches() {
        return branchRepository.findAllByOrderByIdAsc();
    }

    @Transactional
    @CacheEvict(value = "lookups_branches", allEntries = true)
    public Branch createBranch(BranchRequest req) {
        String name = req.name().trim();
        if (branchRepository.findByNameIgnoreCase(name).isPresent()) {
            throw new ApiException(HttpStatus.CONFLICT, "Chi nhánh đã tồn tại.");
        }
        return branchRepository.save(Branch.builder()
                .name(name)
                .note(req.note() != null && !req.note().isBlank() ? req.note().trim() : null)
                .isActive(req.isActive() == null || req.isActive())
                .build());
    }

    @Transactional
    @CacheEvict(value = "lookups_branches", allEntries = true)
    public Branch updateBranch(Long id, BranchRequest req) {
        Branch branch = branchRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy chi nhánh."));
        String name = req.name().trim();
        branchRepository.findByNameIgnoreCase(name)
                .filter(other -> !other.getId().equals(id))
                .ifPresent(other -> {
                    throw new ApiException(HttpStatus.CONFLICT, "Tên chi nhánh đã tồn tại.");
                });
        branch.setName(name);
        branch.setNote(req.note() != null && !req.note().isBlank() ? req.note().trim() : null);
        if (req.isActive() != null) {
            branch.setIsActive(req.isActive());
        }
        return branchRepository.save(branch);
    }
}
