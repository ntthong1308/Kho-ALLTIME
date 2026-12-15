package com.example.khoquancaphebe.controller;

import com.example.khoquancaphebe.dto.admin.AdminDtos.AuditLogDto;
import com.example.khoquancaphebe.entity.StockAuditLog;
import com.example.khoquancaphebe.repository.StockAuditLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/reports")
@RequiredArgsConstructor
public class ReportController {

    private final StockAuditLogRepository auditLogRepository;

    public record PagedAuditLogResponse(
            List<AuditLogDto> items,
            int page,
            int size,
            long totalElements,
            int totalPages
    ) {
    }

    @GetMapping("/audit-logs")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<List<AuditLogDto>> getAuditLogs(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size
    ) {
        int safeSize = Math.min(Math.max(size, 1), 200);
        int safePage = Math.max(page, 0);
        List<AuditLogDto> logs = auditLogRepository.findPagedWithActor(PageRequest.of(safePage, safeSize))
                .getContent().stream()
                .map(this::toDto)
                .toList();
        return ResponseEntity.ok(logs);
    }

    @GetMapping("/audit-logs/paged")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public ResponseEntity<PagedAuditLogResponse> getAuditLogsPaged(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size
    ) {
        int safeSize = Math.min(Math.max(size, 1), 100);
        int safePage = Math.max(page, 0);
        Page<StockAuditLog> result = auditLogRepository.findPagedWithActor(PageRequest.of(safePage, safeSize));
        List<AuditLogDto> items = result.getContent().stream().map(this::toDto).toList();
        return ResponseEntity.ok(new PagedAuditLogResponse(
                items,
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages()
        ));
    }

    private AuditLogDto toDto(StockAuditLog log) {
        return new AuditLogDto(
                log.getId(),
                log.getEntityType().name(),
                log.getEntityId(),
                log.getAction().name(),
                log.getActor().getFullName(),
                log.getOldData(),
                log.getNewData(),
                log.getReason(),
                log.getCreatedAt()
        );
    }
}
