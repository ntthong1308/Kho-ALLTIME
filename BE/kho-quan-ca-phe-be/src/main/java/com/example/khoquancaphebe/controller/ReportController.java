package com.example.khoquancaphebe.controller;

import com.example.khoquancaphebe.dto.admin.AdminDtos.AuditLogDto;
import com.example.khoquancaphebe.repository.StockAuditLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/reports")
@RequiredArgsConstructor
public class ReportController {

    private final StockAuditLogRepository auditLogRepository;

    @GetMapping("/audit-logs")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<AuditLogDto>> getAuditLogs() {
        List<AuditLogDto> logs = auditLogRepository.findAllByOrderByCreatedAtDescIdDesc().stream()
                .limit(100)
                .map(log -> new AuditLogDto(
                        log.getId(),
                        log.getEntityType().name(),
                        log.getEntityId(),
                        log.getAction().name(),
                        log.getActor().getFullName(),
                        log.getOldData(),
                        log.getNewData(),
                        log.getReason(),
                        log.getCreatedAt()
                ))
                .toList();
        return ResponseEntity.ok(logs);
    }
}
