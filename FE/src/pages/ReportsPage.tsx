import React, { useCallback, useEffect, useState } from 'react';
import { Download, Eye, Search, ShieldAlert, X } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { ImageLightbox } from '../components/ImageLightbox';
import { SecureImage } from '../components/SecureImage';
import { useAuth } from '../context/AuthContext';
import type {
  AuditLogEntry,
  LookupOption,
  Product,
  StockCardEntry,
  StockTransaction,
} from '../types';
import { formatDateTime, formatNumber, resolveMediaUrl, TX_TYPE_LABELS } from '../utils/format';

export const ReportsPage: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const defaultFrom = () => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  };
  const defaultTo = () => new Date().toISOString().slice(0, 10);

  const [fromDate, setFromDate] = useState(defaultFrom);
  const [toDate, setToDate] = useState(defaultTo);
  const [typeFilter, setTypeFilter] = useState('');
  const [shiftFilter, setShiftFilter] = useState('');
  const [staffFilter, setStaffFilter] = useState('');

  const [appliedFilters, setAppliedFilters] = useState(() => ({
    fromDate: defaultFrom(),
    toDate: defaultTo(),
    typeFilter: '',
    shiftFilter: '',
    staffFilter: '',
  }));

  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [stockCard, setStockCard] = useState<StockCardEntry[]>([]);

  const [shifts, setShifts] = useState<LookupOption[]>([]);
  const [staffList, setStaffList] = useState<LookupOption[]>([]);
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [detailTx, setDetailTx] = useState<StockTransaction | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [lightbox, setLightbox] = useState<{
    images: string[];
    index: number;
    title?: string;
  } | null>(null);
  const [loadingReports, setLoadingReports] = useState(false);
  const [auditPage, setAuditPage] = useState(0);
  const [auditTotalPages, setAuditTotalPages] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const loadLookups = useCallback(async () => {
    try {
      const [prods, shiftOpts, staffOpts] = await Promise.all([
        apiRequest<Product[]>('/products'),
        apiRequest<LookupOption[]>('/lookups/shifts'),
        apiRequest<LookupOption[]>('/lookups/staff'),
      ]);
      setProducts(prods);
      setShifts(shiftOpts);
      setStaffList(staffOpts);
      if (prods.length > 0 && !selectedProductId) {
        setSelectedProductId(String(prods[0].id));
      }
    } catch {
      // handled below
    }
  }, [selectedProductId]);

  const loadReports = useCallback(async () => {
    setLoadingReports(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (appliedFilters.fromDate) params.set('fromDate', appliedFilters.fromDate);
      if (appliedFilters.toDate) params.set('toDate', appliedFilters.toDate);
      if (appliedFilters.typeFilter) params.set('type', appliedFilters.typeFilter);
      if (appliedFilters.shiftFilter) params.set('shiftId', appliedFilters.shiftFilter);
      if (appliedFilters.staffFilter) params.set('createdById', appliedFilters.staffFilter);

      const txs = await apiRequest<StockTransaction[]>(`/transactions?${params.toString()}`);
      setTransactions(txs);

      if (isAdmin) {
        const paged = await apiRequest<{
          items: AuditLogEntry[];
          page: number;
          totalPages: number;
        }>(`/reports/audit-logs/paged?page=${auditPage}&size=20`);
        setAuditLogs(paged.items);
        setAuditTotalPages(paged.totalPages);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải báo cáo.');
    } finally {
      setLoadingReports(false);
    }
  }, [appliedFilters, isAdmin, auditPage]);

  const handleSearchReports = (e: React.FormEvent) => {
    e.preventDefault();
    setAuditPage(0);
    setAppliedFilters({
      fromDate,
      toDate,
      typeFilter,
      shiftFilter,
      staffFilter,
    });
  };

  const loadStockCard = useCallback(async () => {
    if (!selectedProductId) return;
    try {
      const entries = await apiRequest<StockCardEntry[]>(`/products/${selectedProductId}/stock-card`);
      setStockCard(entries);
    } catch {
      setStockCard([]);
    }
  }, [selectedProductId]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  useEffect(() => {
    loadStockCard();
  }, [loadStockCard]);

  const selectedProduct = products.find((p) => String(p.id) === selectedProductId);

  const handleCancelTransaction = async () => {
    if (!detailTx || !cancelReason.trim()) return;
    setCancelling(true);
    setError(null);
    try {
      await apiRequest(`/transactions/${detailTx.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      setDetailTx(null);
      setCancelReason('');
      await Promise.all([loadReports(), loadStockCard(), loadLookups()]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể hủy phiếu.');
    } finally {
      setCancelling(false);
    }
  };

  const exportCsv = () => {
    const headers = ['Ma phieu', 'Ngay', 'Loai phieu', 'Ca / Chi nhanh', 'Nguoi tao', 'Trang thai', 'Ghi chu'];
    const rows = transactions.map((tx) => [
      tx.code,
      tx.txDate,
      TX_TYPE_LABELS[tx.type] ?? tx.type,
      tx.shiftName || tx.branchName || '',
      tx.createdByName,
      tx.status,
      `"${(tx.note || '').replace(/"/g, '""')}"`,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bao-cao-phieu-${fromDate}-${toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Top Filter Bar (Hình 9) */}
      <form
        onSubmit={handleSearchReports}
        className="bg-white rounded-2xl border border-[#EAE2DC] p-3.5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-3 py-2 rounded-full border border-[#DDD3CC] text-xs"
            />
            <span className="text-[#8D6E63]">-</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-3 py-2 rounded-full border border-[#DDD3CC] text-xs"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3.5 py-2 rounded-full border border-[#DDD3CC] text-xs bg-white"
          >
            <option value="">Tất cả loại phiếu</option>
            <option value="STOCK_IN">Nhập kho</option>
            <option value="STOCK_OUT">Xuất theo ca</option>
            <option value="WASTE_OUT">Xuất hủy / Hao hụt</option>
            <option value="STOCKTAKE">Kiểm kê điều chỉnh</option>
            <option value="LOAN_OUT">Mượn hàng chi nhánh</option>
            <option value="LOAN_RETURN">Trả hàng chi nhánh</option>
          </select>

          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="px-3.5 py-2 rounded-full border border-[#DDD3CC] text-xs bg-white"
          >
            <option value="">Tất cả ca</option>
            {shifts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className="px-3.5 py-2 rounded-full border border-[#DDD3CC] text-xs bg-white"
          >
            <option value="">Tất cả nhân viên</option>
            {staffList.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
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

        <button
          type="button"
          onClick={exportCsv}
          className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#DDD3CC] bg-white hover:bg-[#FAF6F2] text-xs font-semibold text-[#4E342E] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Xuất CSV/Excel</span>
        </button>
      </form>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Card 1: Thẻ kho chi tiết (Hình 9) */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#EAE2DC] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0">
            <h2 className="text-sm font-bold text-[#2D1E1B]">
              Thẻ kho chi tiết:{' '}
              {selectedProduct ? `${selectedProduct.code} - ${selectedProduct.name}` : '...'}
            </h2>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="px-3 py-1.5 rounded-full border border-[#DDD3CC] text-xs bg-[#FAF8F6] max-w-full"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.code}] {p.name}
                </option>
              ))}
            </select>
          </div>
          {selectedProduct && (
            <span className="px-3 py-1 rounded-full bg-[#FAF6F2] border border-[#E6DDD8] text-xs font-bold text-[#4E342E]">
              Tồn cuối kỳ: {formatNumber(selectedProduct.currentStock)} {selectedProduct.unit}
            </span>
          )}
        </div>

        {/* Mobile Card View: Thẻ kho (< md) */}
        <div className="md:hidden divide-y divide-[#F2ECE8]">
          {stockCard.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#8D6E63]">
              Chưa có phát sinh thẻ kho cho nguyên liệu này.
            </div>
          ) : (
            stockCard.slice(0, 20).map((entry, idx) => (
              <div
                key={`${entry.transactionId}-${idx}`}
                className={`p-4 space-y-1.5 text-xs ${entry.status === 'CANCELLED' ? 'opacity-50 line-through' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#4E342E]">{entry.transactionCode}</span>
                  <span className="text-[11px] text-[#795548]">{formatDateTime(entry.createdAt)}</span>
                </div>
                <div className="flex items-center justify-between text-[#5D4037]">
                  <span>{TX_TYPE_LABELS[entry.type] ?? entry.type} • {entry.shiftName || entry.branchName || 'Kho tổng'}</span>
                  <span>{entry.createdByName}</span>
                </div>
                <div className="flex items-center justify-between bg-[#FAF8F6] rounded-lg px-3 py-1.5 border border-[#EFE8E3]">
                  <span>Trước: <strong>{formatNumber(entry.stockBefore)}</strong></span>
                  <span className={`font-bold ${entry.stockDelta >= 0 ? 'text-[#1E7E45]' : 'text-[#C62828]'}`}>
                    {entry.stockDelta >= 0 ? `+${formatNumber(entry.stockDelta)}` : formatNumber(entry.stockDelta)}
                  </span>
                  <span>Sau: <strong>{formatNumber(entry.stockAfter)}</strong></span>
                </div>
                {entry.note && <div className="text-[11px] text-[#8D6E63]">Ghi chú: {entry.note}</div>}
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs text-left min-w-[820px]">
            <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-[#795548] whitespace-nowrap">
              <tr>
                <th className="px-4 py-2.5">Thời gian</th>
                <th className="px-4 py-2.5">Mã phiếu</th>
                <th className="px-4 py-2.5">Loại phiếu</th>
                <th className="px-4 py-2.5">Ca / Chi nhánh</th>
                <th className="px-4 py-2.5">Người tạo</th>
                <th className="px-4 py-2.5 text-right">Tồn trước</th>
                <th className="px-4 py-2.5 text-right">Biến động (+/-)</th>
                <th className="px-4 py-2.5 text-right">Tồn sau</th>
                <th className="px-4 py-2.5">Ghi chú &amp; Lịch sử sửa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2ECE8]">
              {stockCard.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-[#8D6E63]">
                    Chưa có phát sinh thẻ kho cho nguyên liệu này.
                  </td>
                </tr>
              ) : (
                stockCard.slice(0, 20).map((entry, idx) => (
                  <tr
                    key={`${entry.transactionId}-${idx}`}
                    className={entry.status === 'CANCELLED' ? 'opacity-50 line-through' : ''}
                  >
                    <td className="px-4 py-3 whitespace-nowrap text-[#795548]">
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#4E342E]">
                      {entry.transactionCode}
                    </td>
                    <td className="px-4 py-3">{TX_TYPE_LABELS[entry.type] ?? entry.type}</td>
                    <td className="px-4 py-3 text-[#795548]">
                      {entry.shiftName || entry.branchName || 'Kho tổng'}
                    </td>
                    <td className="px-4 py-3">{entry.createdByName}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatNumber(entry.stockBefore)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right tabular-nums font-bold ${
                        entry.stockDelta >= 0 ? 'text-[#1E7E45]' : 'text-[#C62828]'
                      }`}
                    >
                      {entry.stockDelta >= 0
                        ? `+${formatNumber(entry.stockDelta)}`
                        : formatNumber(entry.stockDelta)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-bold text-[#2D1E1B]">
                      {formatNumber(entry.stockAfter)}
                    </td>
                    <td className="px-4 py-3 text-[#795548]">{entry.note || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Card 2: Nhật ký phiếu gần đây (Hình 9) */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EAE2DC] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#2D1E1B]">Nhật ký phiếu gần đây</h2>
          <span className="text-[11px] text-[#8D6E63]">Cập nhật tự động theo thời gian thực</span>
        </div>
        {/* Mobile Card View: Nhật ký phiếu (< md) */}
        <div className="md:hidden divide-y divide-[#F2ECE8]">
          {loadingReports ? (
            <div className="px-4 py-8 text-center text-xs text-[#8D6E63]">
              Đang tải nhật ký phiếu...
            </div>
          ) : transactions.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#8D6E63]">
              Không có phiếu nào trong khoảng thời gian đã chọn.
            </div>
          ) : (
            transactions.map((tx) => {
              const statusBadge =
                tx.status === 'CANCELLED'
                  ? { label: 'ĐÃ HỦY', cls: 'bg-gray-100 text-gray-500' }
                  : tx.type === 'STOCKTAKE'
                  ? { label: 'ĐÃ ĐIỀU CHỈNH', cls: 'bg-[#FEF3DC] text-[#B4690E]' }
                  : { label: 'ĐÃ LƯU', cls: 'bg-[#EAF6EE] text-[#1E7E45]' };
              return (
                <div key={tx.id} className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#4E342E]">{tx.code}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadge.cls}`}>
                      {statusBadge.label}
                    </span>
                  </div>
                  <div className="text-[#5D4037]">
                    {TX_TYPE_LABELS[tx.type] ?? tx.type} • {tx.shiftName || tx.branchName || 'Kho tổng'} • {tx.createdByName}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-[#8D6E63]">{formatDateTime(tx.createdAt)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setDetailTx(tx);
                        setCancelReason('');
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-[#4E342E] hover:underline cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Xem / Truy xuất</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs text-left min-w-[740px]">
            <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-[#795548] whitespace-nowrap">
              <tr>
                <th className="px-4 py-2.5">Mã phiếu</th>
                <th className="px-4 py-2.5">Thời gian</th>
                <th className="px-4 py-2.5">Loại phiếu</th>
                <th className="px-4 py-2.5">Ca / Chi nhánh</th>
                <th className="px-4 py-2.5">Người tạo</th>
                <th className="px-4 py-2.5 text-center">Trạng thái</th>
                <th className="px-4 py-2.5 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2ECE8]">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#8D6E63]">
                    Không có phiếu nào trong khoảng thời gian đã chọn.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => {
                  const statusBadge =
                    tx.status === 'CANCELLED'
                      ? { label: 'ĐÃ HỦY', cls: 'bg-gray-100 text-gray-500' }
                      : tx.type === 'STOCKTAKE'
                      ? { label: 'ĐÃ ĐIỀU CHỈNH', cls: 'bg-[#FEF3DC] text-[#B4690E]' }
                      : { label: 'ĐÃ LƯU', cls: 'bg-[#EAF6EE] text-[#1E7E45]' };
                  return (
                    <tr key={tx.id} className="hover:bg-[#FAF8F6]">
                      <td className="px-4 py-3 font-mono font-semibold text-[#4E342E] whitespace-nowrap">{tx.code}</td>
                      <td className="px-4 py-3 text-[#795548] whitespace-nowrap">{formatDateTime(tx.createdAt)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{TX_TYPE_LABELS[tx.type] ?? tx.type}</td>
                      <td className="px-4 py-3 text-[#795548] whitespace-nowrap">
                        {tx.shiftName || tx.branchName || 'Kho tổng'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{tx.createdByName}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${statusBadge.cls}`}>
                          {statusBadge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => {
                            setDetailTx(tx);
                            setCancelReason('');
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-[#4E342E] hover:underline cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Xem / Truy xuất</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Log for ADMIN */}
      {isAdmin && auditLogs.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EAE2DC] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#4E342E]" />
              <h2 className="text-sm font-bold text-[#2D1E1B]">Audit Log truy vết thao tác (ADMIN)</h2>
            </div>
            {auditTotalPages > 1 && (
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  disabled={auditPage <= 0}
                  onClick={() => setAuditPage((p) => Math.max(0, p - 1))}
                  className="px-2.5 py-1 rounded-full border border-[#DDD3CC] disabled:opacity-40 cursor-pointer"
                >
                  Trước
                </button>
                <span className="text-[#795548]">
                  Trang {auditPage + 1} / {auditTotalPages}
                </span>
                <button
                  type="button"
                  disabled={auditPage + 1 >= auditTotalPages}
                  onClick={() => setAuditPage((p) => p + 1)}
                  className="px-2.5 py-1 rounded-full border border-[#DDD3CC] disabled:opacity-40 cursor-pointer"
                >
                  Sau
                </button>
              </div>
            )}
          </div>
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-xs text-left min-w-[680px]">
              <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-[#795548] sticky top-0 whitespace-nowrap">
                <tr>
                  <th className="px-4 py-2.5">Thời gian</th>
                  <th className="px-4 py-2.5">Người thực hiện</th>
                  <th className="px-4 py-2.5">Đối tượng</th>
                  <th className="px-4 py-2.5">Hành động</th>
                  <th className="px-4 py-2.5">Lý do / Nội dung</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2ECE8]">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap text-[#795548]">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{log.actorName}</td>
                    <td className="px-4 py-2.5 font-mono">{log.entityType} #{log.entityId}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#4E342E]">{log.action}</td>
                    <td className="px-4 py-2.5 text-[#5D4037]">{log.reason || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Transaction Detail & Cancel Modal */}
      {detailTx && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#2D1E1B]">
                  Chi tiết phiếu {detailTx.code}
                </h2>
                <p className="text-xs text-[#8D6E63]">
                  {TX_TYPE_LABELS[detailTx.type] ?? detailTx.type} • Ngày {detailTx.txDate} • Lập bởi{' '}
                  {detailTx.createdByName}
                </p>
              </div>
              <button
                onClick={() => setDetailTx(null)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              {detailTx.note && (
                <div className="p-3 rounded-xl bg-[#FAF6F2] text-xs text-[#4E342E]">
                  <strong>Ghi chú:</strong> {detailTx.note}
                </div>
              )}

              {(() => {
                const imgs = (detailTx.imageUrls && detailTx.imageUrls.length > 0
                  ? detailTx.imageUrls
                  : detailTx.imageUrl
                  ? [detailTx.imageUrl]
                  : []
                )
                  .map((u) => resolveMediaUrl(u))
                  .filter((u): u is string => Boolean(u));
                if (imgs.length === 0) return null;
                return (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#4E342E]">
                      Hình ảnh đính kèm ({imgs.length} ảnh):
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {imgs.map((imgSrc, idx) => (
                        <div
                          key={`${imgSrc}-${idx}`}
                          className="rounded-xl border border-[#EAE2DC] overflow-hidden bg-[#FAF8F6]"
                        >
                          <SecureImage
                            src={imgSrc}
                            alt={`Ảnh phiếu ${detailTx.code} #${idx + 1}`}
                            className="w-full h-36 object-cover"
                            onClick={() =>
                              setLightbox({
                                images: imgs,
                                index: idx,
                                title: `Phiếu ${detailTx.code}`,
                              })
                            }
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <table className="w-full text-xs text-left border border-[#EAE2DC] rounded-xl overflow-hidden">
                <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-[#795548]">
                  <tr>
                    <th className="px-3 py-2">Mã</th>
                    <th className="px-3 py-2">Tên nguyên liệu</th>
                    <th className="px-3 py-2 text-right">Số lượng</th>
                    <th className="px-3 py-2 text-right">Tồn trước</th>
                    <th className="px-3 py-2 text-right">Tồn sau</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2ECE8]">
                  {detailTx.items.map((i) => (
                    <tr key={i.id}>
                      <td className="px-3 py-2 font-mono">{i.productCode}</td>
                      <td className="px-3 py-2 font-semibold">{i.productName}</td>
                      <td className="px-3 py-2 text-right">
                        {formatNumber(i.quantity)} {i.unit}
                      </td>
                      <td className="px-3 py-2 text-right">{formatNumber(i.stockBefore)}</td>
                      <td className="px-3 py-2 text-right font-bold">{formatNumber(i.stockAfter)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {isAdmin && detailTx.status === 'POSTED' && (
                <div className="pt-3 border-t border-[#EAE2DC] space-y-2">
                  <label className="block text-xs font-semibold text-[#C62828]">
                    Hủy phiếu (ADMIN — tự động hoàn tồn kho và ghi Audit Log)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Nhập lý do hủy phiếu bắt buộc..."
                      className="flex-1 px-3 py-2 rounded-xl border border-[#DDD3CC] text-xs"
                    />
                    <button
                      type="button"
                      disabled={cancelling || !cancelReason.trim()}
                      onClick={handleCancelTransaction}
                      className="px-4 py-2 rounded-full bg-[#C62828] hover:bg-red-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {cancelling ? 'Đang hủy...' : 'Xác nhận hủy phiếu'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {lightbox && (
        <ImageLightbox
          images={lightbox.images}
          initialIndex={lightbox.index}
          title={lightbox.title}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
};
