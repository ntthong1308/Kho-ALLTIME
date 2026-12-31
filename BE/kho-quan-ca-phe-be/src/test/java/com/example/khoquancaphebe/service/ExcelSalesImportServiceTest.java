package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.dto.variance.VarianceDtos.ExcelImportPreviewResponse;
import com.example.khoquancaphebe.entity.MenuItem;
import com.example.khoquancaphebe.repository.MenuItemRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ExcelSalesImportServiceTest {

    @Mock
    private MenuItemRepository menuItemRepository;

    @InjectMocks
    private ExcelSalesImportService excelSalesImportService;

    @Test
    void parseSyntheticXlsxWorkbook() throws Exception {
        MenuItem bacXiu = MenuItem.builder().id(1L).code("C3").name("BẠC XỈU ( ĐÁ )").isActive(true).build();
        MenuItem traVai = MenuItem.builder().id(2L).code("FT3").name("TRÀ VẢI").isActive(true).build();
        when(menuItemRepository.findAll()).thenReturn(List.of(bacXiu, traVai));

        byte[] xlsxBytes = buildSampleXlsx();
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "items_report.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                xlsxBytes
        );

        ExcelImportPreviewResponse preview = excelSalesImportService.parseAndMatch(file, null);
        assertEquals("Tổng hợp", preview.sheetUsed());
        assertEquals(LocalDate.of(2026, 12, 1), preview.detectedFromDate());
        assertEquals(LocalDate.of(2026, 12, 9), preview.detectedToDate());
        assertEquals(2, preview.matchedItems().size());
        assertEquals(30, preview.totalMatchedQty());
        assertEquals(1, preview.unmatchedItems().size());
        assertEquals("UNKNOWN-1", preview.unmatchedItems().get(0).itemCode());
    }

    @Test
    void parseRealUploadedExcelWorkbookIfPresent() throws Exception {
        Path sample = Path.of("C:/Users/nguye/.gemini/antigravity/brain/971a712e-6c14-47dd-a287-258e27dda033/.user_uploaded/media_1797955847423_8710d594.xlsx");
        if (!Files.exists(sample)) {
            return;
        }

        MenuItem bacXiu = MenuItem.builder().id(1L).code("C3").name("BẠC XỈU ( ĐÁ )").isActive(true).build();
        MenuItem traVai = MenuItem.builder().id(2L).code("FT3").name("TRÀ VẢI").isActive(true).build();
        when(menuItemRepository.findAll()).thenReturn(List.of(bacXiu, traVai));

        MockMultipartFile file = new MockMultipartFile(
                "file",
                "items_report_(1).xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                Files.readAllBytes(sample)
        );

        ExcelImportPreviewResponse monthPreview = excelSalesImportService.parseAndMatch(file, null);
        assertEquals("Tổng hợp", monthPreview.sheetUsed());
        assertEquals(2, monthPreview.matchedItems().size());
        assertTrue(monthPreview.totalMatchedQty() > 0);

        ExcelImportPreviewResponse dayPreview = excelSalesImportService.parseAndMatch(file, LocalDate.of(2026, 12, 1));
        assertTrue(dayPreview.sheetUsed().contains("Alltime"));
        assertFalse(dayPreview.matchedItems().isEmpty());
    }

    private byte[] buildSampleXlsx() throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            writeEntry(zos, "xl/workbook.xml", """
                    <?xml version="1.0" encoding="UTF-8"?>
                    <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
                              xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
                      <sheets>
                        <sheet name="Tổng hợp" sheetId="1" r:id="rId1"/>
                      </sheets>
                    </workbook>
                    """);
            writeEntry(zos, "xl/_rels/workbook.xml.rels", """
                    <?xml version="1.0" encoding="UTF-8"?>
                    <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                      <Relationship Id="rId1" Target="worksheets/sheet1.xml"/>
                    </Relationships>
                    """);
            writeEntry(zos, "xl/sharedStrings.xml", """
                    <?xml version="1.0" encoding="UTF-8"?>
                    <sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
                      <si><t>Mã món</t></si>
                      <si><t>Tên món</t></si>
                      <si><t>Số lượng</t></si>
                      <si><t>C3</t></si>
                      <si><t>BẠC XỈU ( ĐÁ )</t></si>
                      <si><t>TRÀ VẢI</t></si>
                      <si><t>UNKNOWN-1</t></si>
                      <si><t>MÓN CHƯA KHAI BÁO</t></si>
                      <si><t>Báo cáo mặt hàng từ 01/12/2026 00:00 đến 09/12/2026 23:59 tại các cửa hàng</t></si>
                    </sst>
                    """);
            writeEntry(zos, "xl/worksheets/sheet1.xml", """
                    <?xml version="1.0" encoding="UTF-8"?>
                    <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
                      <sheetData>
                        <row r="1">
                          <c r="A1" t="s"><v>8</v></c>
                        </row>
                        <row r="2">
                          <c r="A2" t="s"><v>0</v></c>
                          <c r="B2" t="s"><v>1</v></c>
                          <c r="F2" t="s"><v>2</v></c>
                        </row>
                        <row r="3">
                          <c r="A3" t="s"><v>3</v></c>
                          <c r="B3" t="s"><v>4</v></c>
                          <c r="F3"><v>18</v></c>
                        </row>
                        <row r="4">
                          <c r="B4" t="s"><v>5</v></c>
                          <c r="F4"><v>12</v></c>
                        </row>
                        <row r="5">
                          <c r="A5" t="s"><v>6</v></c>
                          <c r="B5" t="s"><v>7</v></c>
                          <c r="F5"><v>5</v></c>
                        </row>
                      </sheetData>
                    </worksheet>
                    """);
        }
        return baos.toByteArray();
    }

    private void writeEntry(ZipOutputStream zos, String name, String content) throws Exception {
        zos.putNextEntry(new ZipEntry(name));
        zos.write(content.trim().getBytes(StandardCharsets.UTF_8));
        zos.closeEntry();
    }
}
