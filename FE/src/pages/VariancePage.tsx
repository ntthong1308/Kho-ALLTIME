import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BarChart2, CheckCircle2, HelpCircle, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { TableRowsSkeleton } from '../components/Skeleton';
import { useToast } from '../context/ToastContext';
import type {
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

export const VariancePage: React.FC = () => {
  const { showSuccess, showError } = useToast();
  const defaultMonth = new Date().toISOString().slice(0, 7);
  const defaultDay = new Date().toISOString().slice(0, 10);

  const [periodMode, setPeriodMode] = useState<'MONTH' | 'DAY'>('MONTH');
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [salesDate, setSalesDate] = useState(defaultDay);
  const [shiftId, setShiftId] = useState<string>('');
  const [unitMode, setUnitMode] = useState<'BASE' | 'WAREHOUSE'>('BASE');
  const [evalFilter, setEvalFilter] = useState<'ALL' | 'OK' | 'OVER_VARIANCE' | 'MISSING_STOCK_OUT'>('ALL');

  const [appliedCriteria, setAppliedCriteria] = useState<{
    periodMode: 'MONTH' | 'DAY';
    selectedMonth: string;
    salesDate: string;
    shiftId: string;
  }>({
    periodMode: 'MONTH',
    selectedMonth: defaultMonth,
    salesDate: defaultDay,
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

  const dateRange = useMemo(() => {
    if (appliedCriteria.periodMode === 'MONTH') {
      return getMonthRange(appliedCriteria.selectedMonth);
    }
    return { fromDate: appliedCriteria.salesDate, toDate: appliedCriteria.salesDate };
  }, [appliedCriteria]);

  const handleSearchVariance = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedCriteria({
      periodMode,
      selectedMonth,
      salesDate,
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

  const loadReconciliation = useCallback(async () => {
    setLoading(true);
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
      setLoading(false);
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
      await loadReconciliation();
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
      await loadReconciliation();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể xóa món đã bán.';
      setError(msg);
      showError(msg);
    } finally {
      setDeletingSold(false);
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

  const periodLabel =
    appliedCriteria.periodMode === 'MONTH'
      ? `Tháng ${Number(appliedCriteria.selectedMonth.split('-')[1])}/${appliedCriteria.selectedMonth.split('-')[0]}`
      : `Ngày ${appliedCriteria.salesDate}`;

  return (
    <div className="space-y-4">
      {/* Top Filter & Mode Bar */}
      <form
        onSubmit={handleSearchVariance}
        className="bg-white rounded-2xl border border-[#EAE2DC] p-3.5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period Toggle: Theo Tháng / Theo Ngày */}
          <div className="inline-flex items-center bg-[#FAF6F2] p-1 rounded-full border border-[#E6DDD8]">
            <button
              type="button"
              onClick={() => setPeriodMode('MONTH')}
              className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                periodMode === 'MONTH' ? 'bg-[#4E342E] text-white' : 'text-[#5D4037]'
              }`}
            >
              Theo Tháng
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('DAY')}
              className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                periodMode === 'DAY' ? 'bg-[#4E342E] text-white' : 'text-[#5D4037]'
              }`}
            >
              Theo Ngày
            </button>
          </div>

          {periodMode === 'MONTH' ? (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3.5 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#2D1E1B]"
            />
          ) : (
            <input
              type="date"
              value={salesDate}
              onChange={(e) => setSalesDate(e.target.value)}
              className="px-3.5 py-2 rounded-full border border-[#DDD3CC] text-xs font-medium text-[#2D1E1B]"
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
        </div>

        <button
          type="button"
          onClick={openSalesModal}
          className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold shadow-sm cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nhập số lượng món bán</span>
        </button>
      </form>

      {/* Sold Summary Strip with Edit & Delete */}
      <div className="bg-[#F3ECE6] border border-[#E6DDD8] rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs text-[#4E342E]">
        <BarChart2 className="w-4 h-4 shrink-0" />
        <strong>Sản lượng đã bán ({periodLabel}):</strong>
        {data && data.soldSummary.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {data.soldSummary.map((s) => (
              <span
                key={s.menuItemId}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#DDD3CC] text-xs font-medium text-[#2D1E1B]"
              >
                <span>
                  {s.menuItemName} (<strong>{s.soldQty} ly</strong>)
                </span>
                <button
                  type="button"
                  title="Sửa số lượng"
                  onClick={openSalesModal}
                  className="p-0.5 rounded hover:bg-[#FAF6F2] text-[#4E342E] cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  title="Xóa món này khỏi sản lượng bán"
                  onClick={() => setDeletingSoldItem(s)}
                  className="p-0.5 rounded hover:bg-red-50 text-[#8D6E63] hover:text-[#C62828] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <span>Chưa có sản lượng bán cho {periodLabel.toLowerCase()}.</span>
        )}
      </div>

      {/* 3 Interactive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#8D6E63]">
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

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Reconciliation Table */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[820px]">
            <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-xs text-[#795548] whitespace-nowrap">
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
                  <input
                    type="date"
                    value={modalDate}
                    onChange={async (e) => {
                      setModalDate(e.target.value);
                      await loadModalSales(e.target.value, modalShiftId);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm bg-white"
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
                        <span className="text-xs text-[#795548]">ly</span>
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
              Bạn có chắc chắn muốn xóa <strong>{deletingSoldItem.menuItemName}</strong> ({deletingSoldItem.soldQty} ly) khỏi dữ liệu {periodLabel.toLowerCase()}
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
    </div>
  );
};
