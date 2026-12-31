import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, BarChart2, CheckCircle2, ChevronDown, ChevronUp, FileSpreadsheet, HelpCircle, Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { TableRowsSkeleton } from '../components/Skeleton';
import { VietnameseDateInput, VietnameseMonthInput } from '../components/VietnameseDateInputs';
import { useToast } from '../context/ToastContext';
import type {
  ExcelImportPreviewResponse,
  LookupOption,
  MenuItem,
  ReconciliationResponse,
  SalesItemOutput,
  SalesLogResponse,
  VarianceEvaluation,
} from '../types';
import { formatNumber } from '../utils/format';

const EVAL_BADGE: Record<VarianceEvaluation, { label: string; className: string }> = {
  OVER_VARIANCE: { label: 'Hao hụt cao', className: 'bg-[#FDECEC] text-[#C62828]' },
  WITHIN_ALLOWANCE: { label: 'Trong định mức', className: 'bg-[#FEF3DC] text-[#B4690E]' },
  MATCHED: { label: 'Khớp số liệu', className: 'bg-[#EAF6EE] text-[#1E7E45]' },
  MISSING_STOCK_OUT: { label: 'Thiếu phiếu xuất', className: 'bg-[#FFF3E0] text-[#E65100]' },
};

function getMonthRange(ym: string): { fromDate: string; toDate: string } {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) {
    const today = new Date().toISOString().slice(0, 10);
    return { fromDate: today, toDate: today };
  }
  const lastDay = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, '0');
  const dd = String(lastDay).padStart(2, '0');
  return { fromDate: `${y}-${mm}-01`, toDate: `${y}-${mm}-${dd}` };
}

function inferMenuUnit(name?: string | null, category?: string | null): string {
  const combined = `${category || ''} ${name || ''}`.toLowerCase();
  if (
    combined.includes('bánh') ||
    combined.includes('croissant') ||
    combined.includes('muffin') ||
    combined.includes('cookie') ||
    combined.includes('tiramisu') ||
    combined.includes('mousse') ||
    combined.includes('cake') ||
    combined.includes('pastry')
  ) {
    return 'cái';
  }
  return 'ly';
}

export const VariancePage: React.FC = () => {
  const { showSuccess, showError } = useToast();
  const defaultMonth = new Date().toISOString().slice(0, 7);
  const defaultDay = new Date().toISOString().slice(0, 10);

  const [periodMode, setPeriodMode] = useState<'DAY' | 'RANGE' | 'MONTH'>('DAY');
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [salesDate, setSalesDate] = useState(defaultDay);
  const [rangeFromDate, setRangeFromDate] = useState(defaultDay);
  const [rangeToDate, setRangeToDate] = useState(defaultDay);
  const [shiftId, setShiftId] = useState<string>('');
  const [unitMode, setUnitMode] = useState<'BASE' | 'WAREHOUSE'>('BASE');
  const [evalFilter, setEvalFilter] = useState<'ALL' | 'OK' | 'OVER_VARIANCE' | 'MISSING_STOCK_OUT'>('ALL');

  const [appliedCriteria, setAppliedCriteria] = useState<{
    periodMode: 'DAY' | 'RANGE' | 'MONTH';
    selectedMonth: string;
    salesDate: string;
    rangeFromDate: string;
    rangeToDate: string;
    shiftId: string;
  }>({
    periodMode: 'DAY',
    selectedMonth: defaultMonth,
    salesDate: defaultDay,
    rangeFromDate: defaultDay,
    rangeToDate: defaultDay,
    shiftId: '',
  });

  const [shifts, setShifts] = useState<LookupOption[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [data, setData] = useState<ReconciliationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Sales Input / Edit Modal
  const [showSalesModal, setShowSalesModal] = useState(false);
  const [modalDate, setModalDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [modalShiftId, setModalShiftId] = useState<string>('');
  const [soldQtyMap, setSoldQtyMap] = useState<Record<number, number>>({});
  const [savingSales, setSavingSales] = useState(false);

  // Delete Sold Item Confirm Modal
  const [deletingSoldItem, setDeletingSoldItem] = useState<SalesItemOutput | null>(null);
  const [deletingSold, setDeletingSold] = useState(false);

  // Reset / Clear Period Sales Modal
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearingSales, setClearingSales] = useState(false);
  const [showSoldDetails, setShowSoldDetails] = useState(false);
  const [soldSearch, setSoldSearch] = useState('');

  // Excel Import State
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [importingExcel, setImportingExcel] = useState(false);
  const [excelPreview, setExcelPreview] = useState<ExcelImportPreviewResponse | null>(null);
  const [excelQtyMap, setExcelQtyMap] = useState<Record<number, number>>({});
  const [excelDate, setExcelDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [excelShiftId, setExcelShiftId] = useState<string>('');
  const [savingExcel, setSavingExcel] = useState(false);
  const [excelConflict, setExcelConflict] = useState<{
    exactDateCount: number;
  } | null>(null);

  const dateRange = useMemo(() => {
    if (appliedCriteria.periodMode === 'MONTH') {
      return getMonthRange(appliedCriteria.selectedMonth);
    }
    if (appliedCriteria.periodMode === 'RANGE') {
      return {
        fromDate: appliedCriteria.rangeFromDate,
        toDate: appliedCriteria.rangeToDate,
      };
    }
    return { fromDate: appliedCriteria.salesDate, toDate: appliedCriteria.salesDate };
  }, [appliedCriteria]);

  const handleSearchVariance = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedCriteria({
      periodMode,
      selectedMonth,
      salesDate,
      rangeFromDate,
      rangeToDate,
      shiftId,
    });
  };

  const loadLookups = useCallback(async () => {
    try {
      const [shiftOpts, menus] = await Promise.all([
        apiRequest<LookupOption[]>('/lookups/shifts'),
        apiRequest<MenuItem[]>('/menu-items'),
      ]);
      setShifts(shiftOpts);
      setMenuItems(menus);
    } catch {
      // handled on main load
    }
  }, []);

  const loadReconciliation = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        fromDate: dateRange.fromDate,
        toDate: dateRange.toDate,
      });
      if (appliedCriteria.shiftId) params.set('shiftId', appliedCriteria.shiftId);
      const res = await apiRequest<ReconciliationResponse>(
        `/variance/reconciliation?${params.toString()}`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải dữ liệu đối chiếu.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [dateRange, appliedCriteria.shiftId]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadReconciliation();
  }, [loadReconciliation]);

  const loadModalSales = async (date: string, sId: string) => {
    const map: Record<number, number> = {};
    for (const m of menuItems) map[m.id] = 0;
    try {
      const params = new URLSearchParams({ salesDate: date });
      if (sId) params.set('shiftId', sId);
      const res = await apiRequest<SalesLogResponse>(`/variance/sales?${params.toString()}`);
      for (const item of res.items) {
        map[item.menuItemId] = item.soldQty;
      }
    } catch {
      // keep zeros
    }
    setSoldQtyMap(map);
  };

  const openSalesModal = async () => {
    const today = new Date().toISOString().slice(0, 10);
    const defaultDate =
      periodMode === 'DAY'
        ? salesDate
        : today.startsWith(selectedMonth)
        ? today
        : dateRange.fromDate;
    const targetShift = shiftId || (shifts[0] ? String(shifts[0].id) : '');
    setModalDate(defaultDate);
    setModalShiftId(targetShift);
    await loadModalSales(defaultDate, targetShift);
    setShowSalesModal(true);
  };

  const handleSaveSales = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSales(true);
    setError(null);
    try {
      await apiRequest<SalesLogResponse>('/variance/sales', {
        method: 'PUT',
        body: JSON.stringify({
          salesDate: modalDate,
          shiftId: modalShiftId ? Number(modalShiftId) : null,
          items: Object.entries(soldQtyMap).map(([id, qty]) => ({
            menuItemId: Number(id),
            soldQty: Math.max(0, Math.floor(qty || 0)),
          })),
        }),
      });
      setShowSalesModal(false);
      showSuccess(`Đã lưu sản lượng bán ngày ${modalDate}`);
      await loadReconciliation(true);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể lưu sản lượng bán.';
      setError(msg);
      showError(msg);
    } finally {
      setSavingSales(false);
    }
  };

  const handleDeleteSoldItem = async () => {
    if (!deletingSoldItem) return;
    setDeletingSold(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        fromDate: dateRange.fromDate,
        toDate: dateRange.toDate,
      });
      if (shiftId) params.set('shiftId', shiftId);
      await apiRequest(
        `/variance/sales/items/${deletingSoldItem.menuItemId}?${params.toString()}`,
        { method: 'DELETE' }
      );
      setDeletingSoldItem(null);
      showSuccess(`Đã xóa món ${deletingSoldItem.menuItemName} khỏi sản lượng bán`);
      await loadReconciliation(true);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể xóa món đã bán.';
      setError(msg);
      showError(msg);
    } finally {
      setDeletingSold(false);
    }
  };

  const handleClearPeriodSales = async () => {
    setClearingSales(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        fromDate: dateRange.fromDate,
        toDate: dateRange.toDate,
      });
      if (appliedCriteria.shiftId) params.set('shiftId', appliedCriteria.shiftId);
      await apiRequest(`/variance/sales?${params.toString()}`, { method: 'DELETE' });
      setShowClearModal(false);
      setEvalFilter('ALL');
      showSuccess(`Đã làm mới toàn bộ dữ liệu sản lượng bán (${periodLabel}) về 0.`);
      await loadReconciliation(true);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể làm mới dữ liệu đối chiếu.';
      setError(msg);
      showError(msg);
    } finally {
      setClearingSales(false);
    }
  };

  const checkExcelConflict = useCallback(async (dateStr: string, sId: string) => {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      setExcelConflict(null);
      return;
    }
    try {
      const exactParams = new URLSearchParams({ salesDate: dateStr });
      if (sId) exactParams.set('shiftId', sId);

      const exactRes = await apiRequest<SalesLogResponse>(`/variance/sales?${exactParams.toString()}`);
      const exactDateCount = exactRes.items?.length ?? 0;
      if (exactDateCount > 0) {
        setExcelConflict({ exactDateCount });
      } else {
        setExcelConflict(null);
      }
    } catch {
      setExcelConflict(null);
    }
  }, []);

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportingExcel(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiRequest<ExcelImportPreviewResponse>('/variance/import-excel', {
        method: 'POST',
        body: formData,
      });

      const qtyMap: Record<number, number> = {};
      res.matchedItems.forEach((item) => {
        qtyMap[item.menuItemId] = item.soldQty;
      });
      setExcelQtyMap(qtyMap);
      const defaultImportDate =
        res.detectedToDate ||
        (appliedCriteria.periodMode === 'DAY'
          ? appliedCriteria.salesDate
          : new Date().toISOString().slice(0, 10));
      setExcelDate(defaultImportDate);
      setExcelShiftId(appliedCriteria.shiftId);
      setExcelPreview(res);
      await checkExcelConflict(defaultImportDate, appliedCriteria.shiftId);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể đọc file Excel.';
      setError(msg);
      showError(msg);
    } finally {
      setImportingExcel(false);
    }
  };

  const handleSaveExcelImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!excelPreview) return;
    const items = Object.entries(excelQtyMap)
      .map(([id, qty]) => ({
        menuItemId: Number(id),
        soldQty: Math.max(0, Math.floor(qty || 0)),
      }))
      .filter((x) => x.soldQty > 0);

    if (items.length === 0) {
      showError('Không có món hợp lệ nào để lưu.');
      return;
    }

    setSavingExcel(true);
    setError(null);
    try {
      const noteText =
        excelPreview.detectedFromDate && excelPreview.detectedToDate
          ? `Import Excel (${excelPreview.detectedFromDate} -> ${excelPreview.detectedToDate})`
          : `Import Excel (${excelPreview.sheetUsed})`;
      await apiRequest<SalesLogResponse>('/variance/sales', {
        method: 'PUT',
        body: JSON.stringify({
          salesDate: excelDate,
          shiftId: excelShiftId ? Number(excelShiftId) : null,
          note: noteText,
          items,
        }),
      });
      const detectedFrom = excelPreview.detectedFromDate;
      const detectedTo = excelPreview.detectedToDate;
      setExcelPreview(null);
      showSuccess(`Đã import ${items.length} món bán ngày ${excelDate.split('-').reverse().join('/')}`);

      if (detectedFrom && detectedTo && detectedFrom !== detectedTo) {
        setPeriodMode('RANGE');
        setRangeFromDate(detectedFrom);
        setRangeToDate(detectedTo);
        setAppliedCriteria((prev) => ({
          ...prev,
          periodMode: 'RANGE',
          rangeFromDate: detectedFrom,
          rangeToDate: detectedTo,
          shiftId: excelShiftId,
        }));
      } else {
        setPeriodMode('DAY');
        setSalesDate(excelDate);
        setAppliedCriteria((prev) => ({
          ...prev,
          periodMode: 'DAY',
          salesDate: excelDate,
          shiftId: excelShiftId,
        }));
      }
      await loadReconciliation(true);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể lưu dữ liệu import Excel.';
      setError(msg);
      showError(msg);
    } finally {
      setSavingExcel(false);
    }
  };

  const varianceKpi = useMemo(() => {
    const rows = data?.rows ?? [];
    const okCount = rows.filter(
      (r) => r.evaluation === 'MATCHED' || r.evaluation === 'WITHIN_ALLOWANCE'
    ).length;
    const overCount = rows.filter((r) => r.evaluation === 'OVER_VARIANCE').length;
    const missingCount = rows.filter((r) => r.evaluation === 'MISSING_STOCK_OUT').length;
    return { okCount, overCount, missingCount };
  }, [data]);

  const filteredRows = useMemo(() => {
    const rows = data?.rows ?? [];
    if (evalFilter === 'OK') {
      return rows.filter(
        (r) => r.evaluation === 'MATCHED' || r.evaluation === 'WITHIN_ALLOWANCE'
      );
    }
    if (evalFilter === 'OVER_VARIANCE' || evalFilter === 'MISSING_STOCK_OUT') {
      return rows.filter((r) => r.evaluation === evalFilter);
    }
    return rows;
  }, [data, evalFilter]);

  const periodLabel = (() => {
    if (appliedCriteria.periodMode === 'MONTH') {
      const [y, m] = appliedCriteria.selectedMonth.split('-');
      return `Tháng ${Number(m)}/${y}`;
    }
    if (appliedCriteria.periodMode === 'RANGE') {
      const [fy, fm, fd] = appliedCriteria.rangeFromDate.split('-');
      const [ty, tm, td] = appliedCriteria.rangeToDate.split('-');
      return `${fd}/${fm}/${fy} – ${td}/${tm}/${ty}`;
    }
    const [dy, dm, dd] = appliedCriteria.salesDate.split('-');
    return `Ngày ${dd}/${dm}/${dy}`;
  })();

  return (
    <div className="space-y-4 lg:flex lg:flex-col lg:h-full lg:min-h-0">
      {/* Top Filter & Mode Bar */}
      <form
        onSubmit={handleSearchVariance}
        className="bg-white rounded-2xl border border-[#EAE2DC] p-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0"
      >
        <div className="flex flex-wrap items-center gap-2.5">
                {/* Period Toggle: Theo Ngày / Khoảng ngày / Theo Tháng */}
                <div className="inline-flex items-center bg-[#FAF6F2] p-1 rounded-full border border-[#E6DDD8]">
                  {(
                    [
                      { key: 'DAY', label: 'Theo Ngày' },
                      { key: 'RANGE', label: 'Khoảng ngày' },
                      { key: 'MONTH', label: 'Theo Tháng' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setPeriodMode(opt.key)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        periodMode === opt.key ? 'bg-[#4E342E] text-white' : 'text-[#5D4037]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {periodMode === 'DAY' ? (
                  <VietnameseDateInput
                    value={salesDate}
                    onChange={setSalesDate}
                    className="rounded-full font-medium"
                  />
                ) : periodMode === 'RANGE' ? (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <VietnameseDateInput
                      value={rangeFromDate}
                      onChange={setRangeFromDate}
                      className="rounded-full font-medium"
                    />
                    <span className="text-[#8D6E63]">→</span>
                    <VietnameseDateInput
                      value={rangeToDate}
                      onChange={setRangeToDate}
                      className="rounded-full font-medium"
                    />
                  </div>
                ) : (
                  <VietnameseMonthInput
                    value={selectedMonth}
                    onChange={setSelectedMonth}
                  />
                )}

                <select
                  value={shiftId}
                  onChange={(e) => setShiftId(e.target.value)}
                  className="px-3.5 py-2 rounded-full border border-[#DDD3CC] text-xs font-medium bg-white text-[#2D1E1B]"
                >
                  <option value="">Tất cả ca</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold shadow-sm whitespace-nowrap cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Tìm kiếm</span>
                </button>
              </div>

              <div className="inline-flex items-center bg-[#FAF6F2] p-1 rounded-full border border-[#E6DDD8]">
                <button
                  type="button"
                  onClick={() => setUnitMode('BASE')}
                  className={`px-3.5 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                    unitMode === 'BASE' ? 'bg-[#4E342E] text-white' : 'text-[#5D4037]'
                  }`}
                >
                  Đơn vị pha chế: Gram / ml
                </button>
                <button
                  type="button"
                  onClick={() => setUnitMode('WAREHOUSE')}
                  className={`px-3.5 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                    unitMode === 'WAREHOUSE' ? 'bg-[#4E342E] text-white' : 'text-[#5D4037]'
                  }`}
                >
                  Đơn vị kho: Gói / Lon
                </button>
              </div>
      </form>

      {/* Sold Summary Card (Collapsible + Clear All) */}
      {(() => {
        const soldList = data?.soldSummary ?? [];
        const totalSoldCount = soldList.reduce((acc, s) => acc + (s.soldQty || 0), 0);
        const q = soldSearch.trim().toLowerCase();
        const filteredSold = [...soldList]
          .sort((a, b) => (b.soldQty || 0) - (a.soldQty || 0))
          .filter((s) => !q || s.menuItemName.toLowerCase().includes(q) || s.menuItemCode.toLowerCase().includes(q));

        return (
          <div className="bg-[#F3ECE6] border border-[#E6DDD8] rounded-2xl overflow-hidden text-xs text-[#4E342E] shrink-0">
            <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <BarChart2 className="w-4 h-4 shrink-0" />
                <strong>Sản lượng đã bán ({periodLabel}):</strong>
                {soldList.length > 0 ? (
                  <>
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#DDD3CC] font-semibold text-[#2D1E1B]">
                      {soldList.length} món
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#DDD3CC] font-semibold text-[#4E342E]">
                      Tổng {formatNumber(totalSoldCount)}
                    </span>
                  </>
                ) : (
                  <span className="text-[#795548]">Chưa có sản lượng bán cho {periodLabel.toLowerCase()}.</span>
                )}
              </div>

              {soldList.length > 0 && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowSoldDetails((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-[#DDD3CC] hover:bg-[#FAF6F2] text-[#4E342E] font-semibold cursor-pointer"
                  >
                    <span>{showSoldDetails ? 'Thu gọn' : `Xem danh sách (${soldList.length})`}</span>
                    {showSoldDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowClearModal(true)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FDECEC] border border-[#F5C6C6] hover:bg-[#FAD4D4] text-[#C62828] font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa tất cả</span>
                  </button>
                </div>
              )}
            </div>

            {showSoldDetails && soldList.length > 0 && (
              <div className="px-4 pb-3.5 pt-2 border-t border-[#E6DDD8] bg-[#FAF6F2] space-y-2.5">
                <div className="relative max-w-xs">
                  <Search className="w-3.5 h-3.5 text-[#8D6E63] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={soldSearch}
                    onChange={(e) => setSoldSearch(e.target.value)}
                    placeholder="Tìm nhanh tên món..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-full border border-[#DDD3CC] bg-white text-xs focus:outline-none focus:border-[#4E342E]"
                  />
                </div>

                {filteredSold.length === 0 ? (
                  <div className="py-3 text-center text-[#8D6E63]">Không tìm thấy món phù hợp.</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
                    {filteredSold.map((s) => (
                      <div
                        key={s.menuItemId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-[#E6DDD8] hover:border-[#C7B8AE] transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[#2D1E1B] truncate" title={s.menuItemName}>
                            {s.menuItemName}
                          </div>
                          <div className="text-[11px] text-[#795548] font-medium">
                            <strong className="text-[#4E342E]">{formatNumber(s.soldQty)}</strong> {s.unit || 'ly'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            title="Sửa số lượng"
                            onClick={openSalesModal}
                            className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#4E342E] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Xóa món này khỏi sản lượng bán"
                            onClick={() => setDeletingSoldItem(s)}
                            className="p-1.5 rounded-lg hover:bg-red-50 text-[#8D6E63] hover:text-[#C62828] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* 3 Interactive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0">
        <button
          type="button"
          onClick={() => setEvalFilter((f) => (f === 'OK' ? 'ALL' : 'OK'))}
          className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${
            evalFilter === 'OK'
              ? 'bg-[#EAF6EE] border-[#1E7E45] ring-2 ring-[#1E7E45]/20'
              : 'bg-white border-[#EAE2DC] hover:border-[#1E7E45]/50'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#1E7E45]">
            <span>Khớp / Trong định mức</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-[#2D1E1B] mt-2">{varianceKpi.okCount} mã</div>
        </button>

        <button
          type="button"
          onClick={() => setEvalFilter((f) => (f === 'OVER_VARIANCE' ? 'ALL' : 'OVER_VARIANCE'))}
          className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${
            evalFilter === 'OVER_VARIANCE'
              ? 'bg-[#FDECEC] border-[#C62828] ring-2 ring-[#C62828]/20'
              : 'bg-white border-[#EAE2DC] hover:border-[#C62828]/50'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#C62828]">
            <span>Hao hụt cao (cần kiểm tra)</span>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-[#2D1E1B] mt-2">{varianceKpi.overCount} mã</div>
        </button>

        <button
          type="button"
          onClick={() =>
            setEvalFilter((f) => (f === 'MISSING_STOCK_OUT' ? 'ALL' : 'MISSING_STOCK_OUT'))
          }
          className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${
            evalFilter === 'MISSING_STOCK_OUT'
              ? 'bg-[#FFF3E0] border-[#E65100] ring-2 ring-[#E65100]/20'
              : 'bg-white border-[#EAE2DC] hover:border-[#E65100]/50'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#E65100]">
            <span>Thiếu phiếu xuất kho</span>
            <HelpCircle className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-[#2D1E1B] mt-2">{varianceKpi.missingCount} mã</div>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#8D6E63] shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            Công thức: <strong>Chênh lệch = Kho pha chế thực tế − Tiêu thụ theo công thức − Xuất hủy khai báo</strong> (Bấm vào thẻ trên để lọc nhanh).
          </span>
          {evalFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setEvalFilter('ALL')}
              className="font-semibold text-[#4E342E] hover:underline cursor-pointer"
            >
              Xem tất cả ({data?.rows.length ?? 0} mã)
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx"
            onChange={handleExcelFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={importingExcel}
            onClick={() => excelInputRef.current?.click()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#4E342E] bg-[#FAF6F2] hover:bg-[#EFE8E3] text-[#4E342E] text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{importingExcel ? 'Đang đọc Excel...' : 'Import Excel'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowClearModal(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#DDD3CC] bg-white hover:bg-[#FAF6F2] text-[#4E342E] text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Tạo mới</span>
          </button>
          <button
            type="button"
            onClick={openSalesModal}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nhập số lượng món bán</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm shrink-0">
          {error}
        </div>
      )}

      {/* Reconciliation Table */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden lg:flex-1 lg:min-h-0 lg:flex lg:flex-col">
        <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
          <table className="w-full text-sm text-left min-w-[820px]">
            <thead className="sticky top-0 z-10 bg-[#FAF6F2] border-b border-[#EAE2DC] text-xs text-[#795548] whitespace-nowrap">
              <tr>
                <th className="px-4 py-3 font-semibold">Mã hàng</th>
                <th className="px-4 py-3 font-semibold">Tên nguyên liệu</th>
                <th className="px-4 py-3 font-semibold">ĐVT đối chiếu</th>
                <th className="px-4 py-3 font-semibold text-right">Tiêu thụ theo công thức</th>
                <th className="px-4 py-3 font-semibold text-right">Kho pha chế thực tế</th>
                <th className="px-4 py-3 font-semibold text-right">Xuất hủy khai báo</th>
                <th className="px-4 py-3 font-semibold text-right">Chênh lệch hao hụt</th>
                <th className="px-4 py-3 font-semibold text-center">Đánh giá</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2ECE8]">
              {loading ? (
                <TableRowsSkeleton cols={8} rows={5} />
              ) : !data || filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[#8D6E63]">
                    {evalFilter !== 'ALL'
                      ? 'Không có nguyên liệu nào thuộc nhóm đánh giá này.'
                      : `Chưa có dữ liệu tiêu thụ hoặc xuất kho cho ${periodLabel.toLowerCase()}.`}
                  </td>
                </tr>
              ) : (
                filteredRows.map((r) => {
                  const isBase = unitMode === 'BASE';
                  const unit = isBase ? r.baseUnit : r.warehouseUnit;
                  const theo = isBase ? r.theoreticalBaseQty : r.theoreticalWarehouseQty;
                  const actual = isBase ? r.actualOutBaseQty : r.actualOutWarehouseQty;
                  const waste = isBase ? r.wasteBaseQty : r.wasteWarehouseQty;
                  const variance = isBase ? r.varianceBaseQty : r.varianceWarehouseQty;
                  const badge = EVAL_BADGE[r.evaluation];
                  const sign = variance > 0 ? '+' : '';

                  return (
                    <tr key={r.productId} className="hover:bg-[#FAF8F6]">
                      <td className="px-4 py-3.5 font-mono text-xs text-[#795548]">{r.productCode}</td>
                      <td className="px-4 py-3.5 font-semibold text-[#2D1E1B]">{r.productName}</td>
                      <td className="px-4 py-3.5 text-[#5D4037]">{unit}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#5D4037]">
                        {formatNumber(theo, 2)} {unit}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <div className="font-semibold text-[#2D1E1B]">
                          {formatNumber(actual, 2)} {unit}
                        </div>
                        {isBase && (
                          <div className="text-[11px] text-[#8D6E63]">
                            ({formatNumber(r.actualOutWarehouseQty)} {r.warehouseUnit})
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#5D4037]">
                        <div>
                          {formatNumber(waste, 2)} {unit}
                        </div>
                        {isBase && r.wasteWarehouseQty > 0 && (
                          <div className="text-[11px] text-[#8D6E63]">
                            ({formatNumber(r.wasteWarehouseQty)} {r.warehouseUnit})
                          </div>
                        )}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right tabular-nums font-bold ${
                          r.evaluation === 'OVER_VARIANCE'
                            ? 'text-[#C62828]'
                            : r.evaluation === 'MATCHED'
                            ? 'text-[#1E7E45]'
                            : 'text-[#B4690E]'
                        }`}
                      >
                        {sign}
                        {formatNumber(variance, 2)} {unit}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge.className}`}>
                          {badge.label}
                        </span>
                        <div className="text-[10px] text-[#8D6E63] mt-0.5">
                          Ngưỡng ≤ {formatNumber(r.allowableVariance)}%
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Nhập / Sửa số lượng món bán */}
      {showSalesModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-lg max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#2D1E1B]">Nhập / Sửa số lượng món bán</h2>
                <p className="text-xs text-[#8D6E63]">
                  Chọn ngày &amp; ca bán (nhập lại cùng ngày/ca sẽ cập nhật phiếu cũ)
                </p>
              </div>
              <button
                onClick={() => setShowSalesModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSales} className="p-6 overflow-y-auto flex-1 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">Ngày bán</label>
                  <VietnameseDateInput
                    value={modalDate}
                    onChange={async (val) => {
                      setModalDate(val);
                      await loadModalSales(val, modalShiftId);
                    }}
                    className="w-full rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">Ca bán hàng</label>
                  <select
                    value={modalShiftId}
                    onChange={async (e) => {
                      setModalShiftId(e.target.value);
                      await loadModalSales(modalDate, e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm bg-white"
                  >
                    <option value="">-- Cả ngày (không tách ca) --</option>
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="border border-[#EAE2DC] rounded-xl divide-y divide-[#F2ECE8]">
                {menuItems.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#8D6E63]">
                    Chưa có món bán nào. Vui lòng tạo món ở màn hình <strong>Món &amp; Công thức</strong> trước.
                  </div>
                ) : (
                  menuItems.map((m) => (
                    <div key={m.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[#2D1E1B] truncate">{m.name}</div>
                        <div className="text-[11px] text-[#8D6E63]">{m.recipes.length} nguyên liệu</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          min={0}
                          value={soldQtyMap[m.id] ?? 0}
                          onChange={(e) =>
                            setSoldQtyMap((prev) => ({
                              ...prev,
                              [m.id]: Number(e.target.value),
                            }))
                          }
                          className="w-24 px-3 py-1.5 rounded-lg border border-[#DDD3CC] text-right font-bold text-sm"
                        />
                        <span className="text-xs text-[#795548] min-w-[28px]">{inferMenuUnit(m.name, m.category)}</span>
                        {(soldQtyMap[m.id] ?? 0) > 0 && (
                          <button
                            type="button"
                            title="Đặt về 0 (xóa món khỏi ca này)"
                            onClick={() =>
                              setSoldQtyMap((prev) => ({
                                ...prev,
                                [m.id]: 0,
                              }))
                            }
                            className="p-1.5 rounded-lg text-[#8D6E63] hover:text-[#C62828] hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSalesModal(false)}
                  className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingSales || menuItems.length === 0}
                  className="px-5 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingSales ? 'Đang lưu...' : 'Lưu & Đối chiếu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Xác nhận xóa món khỏi sản lượng đã bán */}
      {deletingSoldItem && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-base font-bold text-[#2D1E1B]">Xóa món khỏi sản lượng đã bán</h2>
            <p className="text-sm text-[#5D4037]">
              Bạn có chắc chắn muốn xóa <strong>{deletingSoldItem.menuItemName}</strong> ({deletingSoldItem.soldQty} {deletingSoldItem.unit || 'ly'}) khỏi dữ liệu {periodLabel.toLowerCase()}
              {shiftId ? '' : ' (tất cả ca)'} không?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingSoldItem(null)}
                className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deletingSold}
                onClick={handleDeleteSoldItem}
                className="px-5 py-2 rounded-full bg-[#C62828] hover:bg-red-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {deletingSold ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal: Import Excel Preview */}
      {excelPreview && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#2D1E1B]">
                  Xem trước Import Excel — Sheet "{excelPreview.sheetUsed}"
                </h2>
                <p className="text-xs text-[#8D6E63]">
                  Khớp <strong>{excelPreview.matchedItems.length}</strong> món (Tổng {formatNumber(excelPreview.totalMatchedQty)})
                  {excelPreview.unmatchedItems.length > 0 && (
                    <span className="text-[#B4690E]">
                      {' '}• {excelPreview.unmatchedItems.length} món chưa có trong Món &amp; Công thức
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExcelPreview(null)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveExcelImport} className="p-6 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">Ngày ghi nhận</label>
                  <VietnameseDateInput
                    value={excelDate}
                    onChange={(val) => {
                      setExcelDate(val);
                      checkExcelConflict(val, excelShiftId);
                    }}
                    required
                    className="w-full rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">Ca làm việc</label>
                  <select
                    value={excelShiftId}
                    onChange={(e) => {
                      setExcelShiftId(e.target.value);
                      checkExcelConflict(excelDate, e.target.value);
                    }}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-xs bg-white"
                  >
                    <option value="">Tất cả ca (theo ngày)</option>
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {excelPreview.detectedFromDate && excelPreview.detectedToDate && (
                <div className="px-3.5 py-2 rounded-xl bg-[#EAF6EE] border border-[#C6E6D0] text-xs text-[#1E7E45] flex items-center justify-between gap-2">
                  <span>
                    Nhận diện tự động:{' '}
                    <strong>
                      {excelPreview.detectedFromDate === excelPreview.detectedToDate
                        ? `Báo cáo 1 ngày (${excelPreview.detectedFromDate.split('-').reverse().join('/')})`
                        : `Báo cáo khoảng ngày (${excelPreview.detectedFromDate.split('-').reverse().join('/')} → ${excelPreview.detectedToDate.split('-').reverse().join('/')})`}
                    </strong>
                  </span>
                </div>
              )}

              {excelConflict && excelConflict.exactDateCount > 0 && (
                <div className="px-3.5 py-2.5 rounded-xl border text-xs space-y-1 bg-[#FDECEC] border-[#F5C6C6] text-[#C62828]">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      Cảnh báo ghi đè: Ngày {excelDate.split('-').reverse().join('/')} đã có dữ liệu ({excelConflict.exactDateCount} món)!
                    </span>
                  </div>
                  <p className="text-[11px]">
                    Nếu tiếp tục lưu vào ngày này, dữ liệu bán cũ của ngày đó sẽ bị ghi đè hoàn toàn.
                  </p>
                </div>
              )}

              {excelPreview.matchedItems.length === 0 ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  Không khớp được món nào với danh sách trong <strong>Món &amp; Công thức</strong>. Hãy kiểm tra lại Mã món / Tên món.
                </div>
              ) : (
                <div className="divide-y divide-[#F2ECE8] border border-[#EAE2DC] rounded-xl max-h-64 overflow-y-auto">
                  {excelPreview.matchedItems.map((item) => (
                    <div key={item.menuItemId} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#2D1E1B] truncate">{item.menuItemName}</div>
                        <div className="text-[11px] text-[#8D6E63] font-mono">{item.menuItemCode}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={excelQtyMap[item.menuItemId] ?? 0}
                          onChange={(e) =>
                            setExcelQtyMap((prev) => ({
                              ...prev,
                              [item.menuItemId]: Number(e.target.value),
                            }))
                          }
                          className="w-24 px-3 py-1.5 rounded-xl border border-[#DDD3CC] text-right text-xs font-semibold tabular-nums"
                        />
                        <span className="text-xs text-[#795548] min-w-[28px]">{item.unit || 'ly'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {excelPreview.unmatchedItems.length > 0 && (
                <div className="rounded-xl bg-[#FEF3DC]/60 border border-[#F2D59B] p-3.5 space-y-2">
                  <div className="text-xs font-bold text-[#B4690E]">
                    Món trong file Excel chưa có trong Món &amp; Công thức ({excelPreview.unmatchedItems.length} món — sẽ được bỏ qua):
                  </div>
                  <div className="max-h-28 overflow-y-auto text-[11px] text-[#5D4037] space-y-1">
                    {excelPreview.unmatchedItems.map((u, idx) => (
                      <div key={`${u.rowNumber}-${idx}`} className="flex justify-between gap-2">
                        <span className="truncate">
                          {u.itemCode ? `[${u.itemCode}] ` : ''}
                          {u.itemName}
                        </span>
                        <span className="font-semibold shrink-0">{u.soldQty} {u.unit || 'ly'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setExcelPreview(null)}
                  className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingExcel || excelPreview.matchedItems.length === 0}
                  className="px-5 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingExcel ? 'Đang lưu...' : 'Lưu & Đối chiếu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Xác nhận làm mới / tạo mới dữ liệu đối chiếu */}
      {showClearModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-base font-bold text-[#2D1E1B]">Tạo mới dữ liệu đối chiếu</h2>
            <p className="text-sm text-[#5D4037]">
              Bạn có chắc muốn xóa toàn bộ sản lượng món đã bán của{' '}
              <strong>{periodLabel}</strong>
              {appliedCriteria.shiftId ? ' (ca đang chọn)' : ' (tất cả ca)'} về <strong>0</strong> để nhập lại dữ liệu mới không?
            </p>
            <p className="text-xs text-[#8D6E63]">
              Thao tác này xóa hoàn toàn dữ liệu sản lượng bán trong kỳ (không hoàn lại tồn Kho pha chế) để bạn nhập dữ liệu mới.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowClearModal(false)}
                disabled={clearingSales}
                className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={clearingSales}
                onClick={handleClearPeriodSales}
                className="px-5 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {clearingSales ? 'Đang làm mới...' : 'Xác nhận tạo mới'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
