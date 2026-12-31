package com.example.khoquancaphebe.controller;

import com.example.khoquancaphebe.dto.admin.AdminDtos.*;
import com.example.khoquancaphebe.dto.auth.UserSummaryDto;
import com.example.khoquancaphebe.entity.Branch;
import com.example.khoquancaphebe.entity.Shift;
import com.example.khoquancaphebe.service.AdminService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminController {

    private final AdminService adminService;

    @GetMapping("/users")
    public ResponseEntity<List<UserSummaryDto>> listUsers() {
        return ResponseEntity.ok(adminService.listUsers());
    }

    @PostMapping("/users")
    public ResponseEntity<UserSummaryDto> createUser(@Valid @RequestBody CreateUserRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminService.createUser(request));
    }

    @PutMapping("/users/{id}")
    public ResponseEntity<UserSummaryDto> updateUser(
            @PathVariable Long id,
            @Valid @RequestBody UpdateUserRequest request
    ) {
        return ResponseEntity.ok(adminService.updateUser(id, request));
    }

    @PatchMapping("/users/{id}/toggle-active")
    public ResponseEntity<UserSummaryDto> toggleUserActive(@PathVariable Long id) {
        return ResponseEntity.ok(adminService.toggleUserActive(id));
    }

    @DeleteMapping("/users/{id}")
    public ResponseEntity<Void> deleteUser(@PathVariable Long id) {
        adminService.deleteUser(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/shifts")
    public ResponseEntity<List<Shift>> listShifts() {
        return ResponseEntity.ok(adminService.listShifts());
    }

    @PostMapping("/shifts")
    public ResponseEntity<Shift> createShift(@Valid @RequestBody ShiftRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminService.createShift(request));
    }

    @PutMapping("/shifts/{id}")
    public ResponseEntity<Shift> updateShift(@PathVariable Long id, @Valid @RequestBody ShiftRequest request) {
        return ResponseEntity.ok(adminService.updateShift(id, request));
    }

    @GetMapping("/branches")
    public ResponseEntity<List<Branch>> listBranches() {
        return ResponseEntity.ok(adminService.listBranches());
    }

    @PostMapping("/branches")
    public ResponseEntity<Branch> createBranch(@Valid @RequestBody BranchRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminService.createBranch(request));
    }

    @PutMapping("/branches/{id}")
    public ResponseEntity<Branch> updateBranch(@PathVariable Long id, @Valid @RequestBody BranchRequest request) {
        return ResponseEntity.ok(adminService.updateBranch(id, request));
    }
}
