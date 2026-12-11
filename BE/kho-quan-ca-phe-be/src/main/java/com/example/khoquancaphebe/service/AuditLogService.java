package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.entity.AuditAction;
import com.example.khoquancaphebe.entity.AuditEntityType;
import com.example.khoquancaphebe.entity.StockAuditLog;
import com.example.khoquancaphebe.entity.User;
import com.example.khoquancaphebe.repository.StockAuditLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
public class AuditLogService {

    private final StockAuditLogRepository stockAuditLogRepository;
    private final ObjectMapper objectMapper;

    public void log(
            AuditEntityType entityType,
            String entityId,
            AuditAction action,
            User actor,
            Object oldData,
            Object newData,
            String reason
    ) {
        StockAuditLog entry = StockAuditLog.builder()
                .entityType(entityType)
                .entityId(entityId)
                .action(action)
                .actor(actor)
                .oldData(toJson(oldData))
                .newData(toJson(newData))
                .reason(reason)
                .build();
        stockAuditLogRepository.save(entry);
    }

    private String toJson(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof String s) {
            return s;
        }
        return objectMapper.writeValueAsString(value);
    }
}
