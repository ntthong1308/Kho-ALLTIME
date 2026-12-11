package com.example.khoquancaphebe.dto.product;

import java.util.List;

public record ProductImportResult(
        int createdCount,
        int updatedCount,
        List<String> errors
) {
}
