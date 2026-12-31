package com.example.khoquancaphebe.service;

import com.example.khoquancaphebe.dto.variance.VarianceDtos.ExcelImportPreviewResponse;
import com.example.khoquancaphebe.dto.variance.VarianceDtos.ExcelUnmatchedRow;
import com.example.khoquancaphebe.dto.variance.VarianceDtos.SalesItemOutput;
import com.example.khoquancaphebe.entity.MenuItem;
import com.example.khoquancaphebe.config.ApiException;
import com.example.khoquancaphebe.repository.MenuItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

import javax.xml.parsers.DocumentBuilderFactory;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

@Service
@RequiredArgsConstructor
public class ExcelSalesImportService {

    private static final Pattern CELL_REF_PATTERN = Pattern.compile("^([A-Z]+)(\\d+)$");
    private static final Pattern REPORT_DATE_RANGE_PATTERN = Pattern.compile(
            "từ\\s*(\\d{2}/\\d{2}/\\d{4}).*?đến\\s*(\\d{2}/\\d{2}/\\d{4})",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );
    private static final DateTimeFormatter VN_DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final MenuItemRepository menuItemRepository;

    public ExcelImportPreviewResponse parseAndMatch(MultipartFile file, LocalDate targetDate) {
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Vui lòng chọn file Excel (.xlsx) để import.");
        }
        String filename = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase() : "";
        if (!filename.endsWith(".xlsx")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Chỉ hỗ trợ định dạng file Excel .xlsx.");
        }

        Map<String, byte[]> entries = readZipEntries(file);
        List<String> sharedStrings = parseSharedStrings(entries.get("xl/sharedStrings.xml"));
        List<SheetRef> sheets = parseWorkbookSheets(entries.get("xl/workbook.xml"), entries.get("xl/_rels/workbook.xml.rels"));
        if (sheets.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "File Excel không có sheet dữ liệu hợp lệ.");
        }

        DetectedRange detectedRange = detectReportDateRange(sheets, entries, sharedStrings);
        LocalDate effectiveTargetDate = targetDate;
        if (effectiveTargetDate == null && detectedRange.fromDate != null && detectedRange.fromDate.equals(detectedRange.toDate)) {
            effectiveTargetDate = detectedRange.fromDate;
        }

        ParsedSheet selected = selectBestSheet(sheets, entries, sharedStrings, effectiveTargetDate);
        if (selected == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Không tìm thấy cột Mã món / Tên món / Số lượng trong file Excel.");
        }

        List<MenuItem> allMenus = menuItemRepository.findAll();
        Map<String, MenuItem> byCode = new HashMap<>();
        Map<String, MenuItem> byName = new HashMap<>();
        for (MenuItem m : allMenus) {
            if (m.getCode() != null && !m.getCode().isBlank()) {
                byCode.put(m.getCode().trim().toUpperCase(Locale.ROOT), m);
            }
            if (m.getName() != null && !m.getName().isBlank()) {
                byName.put(normalizeName(m.getName()), m);
            }
        }

        Map<Long, MenuItem> matchedMenuMap = new LinkedHashMap<>();
        Map<Long, Integer> matchedQtyMap = new LinkedHashMap<>();
        Map<Long, String> matchedUnitMap = new LinkedHashMap<>();
        List<ExcelUnmatchedRow> unmatched = new ArrayList<>();
        int totalRowsRead = 0;

        for (Map.Entry<Integer, Map<Integer, String>> rowEntry : selected.rows.entrySet()) {
            int rowNum = rowEntry.getKey();
            if (rowNum <= selected.headerRowNum) continue;

            Map<Integer, String> cols = rowEntry.getValue();
            String code = getTrimmed(cols.get(selected.codeCol));
            String name = getTrimmed(cols.get(selected.nameCol));
            String rawUnit = selected.unitCol >= 0 ? getTrimmed(cols.get(selected.unitCol)) : "";
            String qtyRaw = getTrimmed(cols.get(selected.qtyCol));

            if (code.equalsIgnoreCase("SUM") || code.equalsIgnoreCase("TỔNG") || name.isEmpty()) {
                continue;
            }
            Integer qty = parseQuantity(qtyRaw);
            if (qty == null || qty <= 0) {
                continue;
            }
            totalRowsRead++;

            MenuItem matched = null;
            if (!code.isEmpty()) {
                matched = byCode.get(code.toUpperCase(Locale.ROOT));
            }
            if (matched == null) {
                matched = byName.get(normalizeName(name));
            }

            String resolvedUnit = resolveUnit(rawUnit, matched != null ? matched.getCategory() : null, matched != null ? matched.getName() : name);
            if (matched != null) {
                matchedMenuMap.putIfAbsent(matched.getId(), matched);
                matchedQtyMap.merge(matched.getId(), qty, Integer::sum);
                matchedUnitMap.putIfAbsent(matched.getId(), resolvedUnit);
            } else {
                unmatched.add(new ExcelUnmatchedRow(rowNum, code, name, qty, resolvedUnit));
            }
        }

        List<SalesItemOutput> matchedItems = new ArrayList<>();
        int totalMatchedQty = 0;
        for (Map.Entry<Long, Integer> entry : matchedQtyMap.entrySet()) {
            MenuItem m = matchedMenuMap.get(entry.getKey());
            int qty = entry.getValue();
            totalMatchedQty += qty;
            matchedItems.add(new SalesItemOutput(
                    m.getId(),
                    m.getCode(),
                    m.getName(),
                    qty,
                    matchedUnitMap.getOrDefault(m.getId(), "ly")
            ));
        }
        matchedItems.sort(Comparator.comparing(SalesItemOutput::menuItemCode, Comparator.nullsLast(String::compareToIgnoreCase)));

        return new ExcelImportPreviewResponse(
                selected.sheetName,
                detectedRange.fromDate,
                detectedRange.toDate,
                totalRowsRead,
                totalMatchedQty,
                matchedItems,
                unmatched
        );
    }

    private DetectedRange detectReportDateRange(
            List<SheetRef> sheets,
            Map<String, byte[]> entries,
            List<String> sharedStrings
    ) {
        for (SheetRef ref : sheets) {
            byte[] xml = entries.get(ref.entryPath);
            if (xml == null) continue;
            TreeMap<Integer, Map<Integer, String>> rows = parseSheetRows(xml, sharedStrings);
            for (Map.Entry<Integer, Map<Integer, String>> rowEntry : rows.entrySet()) {
                if (rowEntry.getKey() > 5) break;
                for (String cellVal : rowEntry.getValue().values()) {
                    if (cellVal == null || cellVal.isBlank()) continue;
                    Matcher m = REPORT_DATE_RANGE_PATTERN.matcher(cellVal);
                    if (m.find()) {
                        try {
                            LocalDate from = LocalDate.parse(m.group(1), VN_DATE_FMT);
                            LocalDate to = LocalDate.parse(m.group(2), VN_DATE_FMT);
                            return new DetectedRange(from, to);
                        } catch (Exception ignored) {
                            // continue searching
                        }
                    }
                }
            }
        }
        return new DetectedRange(null, null);
    }

    private ParsedSheet selectBestSheet(
            List<SheetRef> sheets,
            Map<String, byte[]> entries,
            List<String> sharedStrings,
            LocalDate targetDate
    ) {
        // 1. If targetDate is specified, look for a sheet containing that date column (dd/MM/yyyy)
        if (targetDate != null) {
            String targetDateStr = targetDate.format(VN_DATE_FMT);
            for (SheetRef ref : sheets) {
                byte[] xml = entries.get(ref.entryPath);
                if (xml == null) continue;
                TreeMap<Integer, Map<Integer, String>> rows = parseSheetRows(xml, sharedStrings);
                ParsedSheet parsed = detectDateSheetLayout(ref.name, rows, targetDateStr);
                if (parsed != null) return parsed;
            }
        }

        // 2. Prefer "Tổng hợp" sheet for month/summary totals
        List<SheetRef> ordered = new ArrayList<>(sheets);
        ordered.sort((a, b) -> {
            boolean aSummary = a.name.toLowerCase(Locale.ROOT).contains("tổng hợp");
            boolean bSummary = b.name.toLowerCase(Locale.ROOT).contains("tổng hợp");
            return Boolean.compare(bSummary, aSummary);
        });

        for (SheetRef ref : ordered) {
            byte[] xml = entries.get(ref.entryPath);
            if (xml == null) continue;
            TreeMap<Integer, Map<Integer, String>> rows = parseSheetRows(xml, sharedStrings);
            ParsedSheet parsed = detectSummaryLayout(ref.name, rows);
            if (parsed != null) return parsed;
        }
        return null;
    }

    private ParsedSheet detectSummaryLayout(String sheetName, TreeMap<Integer, Map<Integer, String>> rows) {
        for (Map.Entry<Integer, Map<Integer, String>> entry : rows.entrySet()) {
            if (entry.getKey() > 10) break;
            Map<Integer, String> cols = entry.getValue();
            int codeCol = -1;
            int nameCol = -1;
            int unitCol = -1;
            int qtyCol = -1;
            for (Map.Entry<Integer, String> c : cols.entrySet()) {
                String val = normalizeHeader(c.getValue());
                if (val.equals("mã món") || val.equals("ma mon")) codeCol = c.getKey();
                else if (val.equals("tên món") || val.equals("ten mon")) nameCol = c.getKey();
                else if (val.equals("đơn vị") || val.equals("don vi") || val.equals("đvt")) unitCol = c.getKey();
                else if (val.equals("số lượng") || val.equals("so luong") || val.equals("đã bán") || val.equals("da ban")) {
                    if (qtyCol == -1) qtyCol = c.getKey();
                }
            }
            if (nameCol != -1 && qtyCol != -1) {
                return new ParsedSheet(sheetName, entry.getKey(), codeCol, nameCol, unitCol, qtyCol, rows);
            }
        }
        return null;
    }

    private ParsedSheet detectDateSheetLayout(String sheetName, TreeMap<Integer, Map<Integer, String>> rows, String targetDateStr) {
        int codeCol = -1;
        int nameCol = -1;
        int unitCol = -1;
        int headerRow = -1;
        int dateCol = -1;

        for (Map.Entry<Integer, Map<Integer, String>> entry : rows.entrySet()) {
            if (entry.getKey() > 10) break;
            Map<Integer, String> cols = entry.getValue();
            for (Map.Entry<Integer, String> c : cols.entrySet()) {
                String raw = getTrimmed(c.getValue());
                String norm = normalizeHeader(raw);
                if (norm.equals("mã món") || norm.equals("ma mon")) {
                    codeCol = c.getKey();
                    headerRow = Math.max(headerRow, entry.getKey());
                } else if (norm.equals("tên món") || norm.equals("ten mon")) {
                    nameCol = c.getKey();
                    headerRow = Math.max(headerRow, entry.getKey());
                } else if (norm.equals("đơn vị") || norm.equals("don vi") || norm.equals("đvt")) {
                    unitCol = c.getKey();
                } else if (raw.equals(targetDateStr)) {
                    dateCol = c.getKey();
                }
            }
        }

        if (nameCol != -1 && dateCol != -1) {
            // In multi-day sheets, subheader row (headerRow + 1) has "Đã bán" at dateCol
            int effectiveHeaderRow = headerRow + 1;
            Map<Integer, String> subRow = rows.get(effectiveHeaderRow);
            if (subRow != null && normalizeHeader(subRow.getOrDefault(dateCol, "")).contains("bán")) {
                return new ParsedSheet(sheetName, effectiveHeaderRow, codeCol, nameCol, unitCol, dateCol, rows);
            }
            return new ParsedSheet(sheetName, headerRow, codeCol, nameCol, unitCol, dateCol, rows);
        }
        return null;
    }

    private Map<String, byte[]> readZipEntries(MultipartFile file) {
        Map<String, byte[]> map = new HashMap<>();
        try (ZipInputStream zis = new ZipInputStream(file.getInputStream())) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                if (!entry.isDirectory()) {
                    map.put(entry.getName(), zis.readAllBytes());
                }
                zis.closeEntry();
            }
        } catch (IOException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Không thể đọc file Excel: " + e.getMessage());
        }
        return map;
    }

    private List<String> parseSharedStrings(byte[] xmlBytes) {
        List<String> list = new ArrayList<>();
        if (xmlBytes == null) return list;
        Document doc = parseXml(xmlBytes);
        NodeList siNodes = doc.getElementsByTagName("si");
        for (int i = 0; i < siNodes.getLength(); i++) {
            Element si = (Element) siNodes.item(i);
            NodeList tNodes = si.getElementsByTagName("t");
            StringBuilder sb = new StringBuilder();
            for (int j = 0; j < tNodes.getLength(); j++) {
                sb.append(tNodes.item(j).getTextContent());
            }
            list.add(sb.toString());
        }
        return list;
    }

    private List<SheetRef> parseWorkbookSheets(byte[] workbookXml, byte[] relsXml) {
        List<SheetRef> result = new ArrayList<>();
        if (workbookXml == null || relsXml == null) return result;

        Map<String, String> relTargets = new HashMap<>();
        Document relDoc = parseXml(relsXml);
        NodeList relNodes = relDoc.getElementsByTagName("Relationship");
        for (int i = 0; i < relNodes.getLength(); i++) {
            Element rel = (Element) relNodes.item(i);
            String id = rel.getAttribute("Id");
            String target = rel.getAttribute("Target");
            if (target.startsWith("/")) {
                target = target.substring(1);
            } else if (!target.startsWith("xl/")) {
                target = "xl/" + target;
            }
            relTargets.put(id, target);
        }

        Document wbDoc = parseXml(workbookXml);
        NodeList sheetNodes = wbDoc.getElementsByTagName("sheet");
        for (int i = 0; i < sheetNodes.getLength(); i++) {
            Element sheet = (Element) sheetNodes.item(i);
            String name = sheet.getAttribute("name");
            String rId = sheet.getAttribute("r:id");
            String path = relTargets.get(rId);
            if (path != null) {
                result.add(new SheetRef(name, path));
            }
        }
        return result;
    }

    private TreeMap<Integer, Map<Integer, String>> parseSheetRows(byte[] sheetXml, List<String> sharedStrings) {
        TreeMap<Integer, Map<Integer, String>> rows = new TreeMap<>();
        Document doc = parseXml(sheetXml);
        NodeList rowNodes = doc.getElementsByTagName("row");
        for (int i = 0; i < rowNodes.getLength(); i++) {
            Element rowEl = (Element) rowNodes.item(i);
            String rAttr = rowEl.getAttribute("r");
            int rowNum = rAttr.isEmpty() ? (i + 1) : Integer.parseInt(rAttr);
            Map<Integer, String> cols = new HashMap<>();

            NodeList cellNodes = rowEl.getElementsByTagName("c");
            for (int j = 0; j < cellNodes.getLength(); j++) {
                Element cell = (Element) cellNodes.item(j);
                String ref = cell.getAttribute("r");
                int colIdx = columnRefToIndex(ref);
                if (colIdx < 0) continue;

                String type = cell.getAttribute("t");
                String val = extractCellValue(cell, type, sharedStrings);
                if (val != null && !val.isEmpty()) {
                    cols.put(colIdx, val);
                }
            }
            if (!cols.isEmpty()) {
                rows.put(rowNum, cols);
            }
        }
        return rows;
    }

    private String extractCellValue(Element cell, String type, List<String> sharedStrings) {
        if ("inlineStr".equals(type)) {
            NodeList tNodes = cell.getElementsByTagName("t");
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < tNodes.getLength(); i++) {
                sb.append(tNodes.item(i).getTextContent());
            }
            return sb.toString();
        }
        NodeList vNodes = cell.getElementsByTagName("v");
        if (vNodes.getLength() == 0) return null;
        String raw = vNodes.item(0).getTextContent();
        if ("s".equals(type)) {
            try {
                int idx = Integer.parseInt(raw.trim());
                return idx >= 0 && idx < sharedStrings.size() ? sharedStrings.get(idx) : "";
            } catch (NumberFormatException e) {
                return raw;
            }
        }
        return raw;
    }

    private Document parseXml(byte[] xmlBytes) {
        try {
            DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
            factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
            factory.setNamespaceAware(false);
            try (InputStream is = new ByteArrayInputStream(xmlBytes)) {
                return factory.newDocumentBuilder().parse(is);
            }
        } catch (Exception e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Lỗi cấu trúc XML trong file Excel.");
        }
    }

    private int columnRefToIndex(String ref) {
        if (ref == null || ref.isEmpty()) return -1;
        Matcher m = CELL_REF_PATTERN.matcher(ref.toUpperCase(Locale.ROOT));
        if (!m.matches()) return -1;
        String letters = m.group(1);
        int idx = 0;
        for (int i = 0; i < letters.length(); i++) {
            idx = idx * 26 + (letters.charAt(i) - 'A' + 1);
        }
        return idx - 1;
    }

    private Integer parseQuantity(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String cleaned = raw.trim().replace(",", "");
        try {
            double d = Double.parseDouble(cleaned);
            return (int) Math.round(d);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private String normalizeName(String name) {
        if (name == null) return "";
        return name.trim()
                .replaceAll("\\s*\\(\\s*", " (")
                .replaceAll("\\s*\\)\\s*", ") ")
                .replaceAll("\\s+", " ")
                .trim()
                .toUpperCase(Locale.ROOT);
    }

    private String normalizeHeader(String header) {
        return getTrimmed(header).toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }

    private String resolveUnit(String rawUnit, String category, String name) {
        if (rawUnit != null && !rawUnit.isBlank()) {
            String trimmed = rawUnit.trim().toLowerCase(Locale.ROOT);
            if (trimmed.equals("cái") || trimmed.equals("cai")) return "cái";
            if (trimmed.equals("ly")) return "ly";
            if (!trimmed.equals("món") && !trimmed.equals("mon")) {
                return trimmed;
            }
        }
        String combined = ((category != null ? category : "") + " " + (name != null ? name : "")).toLowerCase(Locale.ROOT);
        if (combined.contains("bánh") || combined.contains("croissant") || combined.contains("muffin")
                || combined.contains("cookie") || combined.contains("tiramisu") || combined.contains("mousse")
                || combined.contains("cake") || combined.contains("pastry") || combined.contains("mochi")) {
            return "cái";
        }
        return "ly";
    }

    private String getTrimmed(String s) {
        return s == null ? "" : s.trim();
    }

    private record DetectedRange(LocalDate fromDate, LocalDate toDate) {}

    private record SheetRef(String name, String entryPath) {}

    private record ParsedSheet(
            String sheetName,
            int headerRowNum,
            int codeCol,
            int nameCol,
            int unitCol,
            int qtyCol,
            TreeMap<Integer, Map<Integer, String>> rows
    ) {}
}
