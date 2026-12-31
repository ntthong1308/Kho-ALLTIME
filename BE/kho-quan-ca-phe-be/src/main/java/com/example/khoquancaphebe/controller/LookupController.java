package com.example.khoquancaphebe.controller;

import com.example.khoquancaphebe.dto.lookup.LookupOptionDto;
import com.example.khoquancaphebe.repository.BranchRepository;
import com.example.khoquancaphebe.repository.ShiftRepository;
import com.example.khoquancaphebe.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/lookups")
@RequiredArgsConstructor
public class LookupController {

    private final ShiftRepository shiftRepository;
    private final BranchRepository branchRepository;
    private final UserRepository userRepository;

    @GetMapping("/shifts")
    @Cacheable("lookups_shifts")
    public ResponseEntity<List<LookupOptionDto>> listActiveShifts() {
        return ResponseEntity.ok(
                shiftRepository.findByIsActiveTrueOrderByIdAsc().stream()
                        .map(s -> new LookupOptionDto(s.getId(), s.getName(), null, s.getIsActive()))
                        .toList()
        );
    }

    @GetMapping("/branches")
    @Cacheable("lookups_branches")
    public ResponseEntity<List<LookupOptionDto>> listActiveBranches() {
        return ResponseEntity.ok(
                branchRepository.findByIsActiveTrueOrderByIdAsc().stream()
                        .map(b -> new LookupOptionDto(b.getId(), b.getName(), b.getNote(), b.getIsActive()))
                        .toList()
        );
    }

    @GetMapping("/staff")
    @Cacheable("lookups_staff")
    public ResponseEntity<List<LookupOptionDto>> listActiveStaff() {
        return ResponseEntity.ok(
                userRepository.findAllByOrderByIdAsc().stream()
                        .filter(u -> Boolean.TRUE.equals(u.getIsActive()))
                        .map(u -> new LookupOptionDto(u.getId(), u.getFullName(), u.getRole().name(), u.getIsActive()))
                        .toList()
        );
    }
}
