import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Boxes,
  Coffee,
  FileText,
  Search,
  TrendingUp,
} from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { CardsSkeleton } from '../components/Skeleton';
import { VietnameseDateInput, VietnameseMonthInput } from '../components/VietnameseDateInputs';
import type {
  LoanSummaryResponse,
  LookupOption,
  Product,
  ReconciliationResponse,
  StockTransaction,
} from '../types';
import { formatDate, formatNumber } from '../utils/format';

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

interface DailyFlowPoint {
  date: string;
  label: string;
  stockIn: number;
  stockOut: number;
  wasteOut: number;
}

export const DashboardPage: React.FC = () => {
  const defaultMonth = new Date().toISOString().slice(0, 7);
  const initialRange = getMonthRange(defaultMonth);

  const [filterMode, setFilterMode] = useState<'MONTH' | 'RANGE'>('MONTH');
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [fromDate, setFromDate] = useState(initialRange.fromDate);
  const [toDate, setToDate] = useState(initialRange.toDate);
  const [appliedRange, setAppliedRange] = useState(initialRange);

  const [products, setProducts] = useState<Product[]>([]);
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);
  const [variance, setVariance] = useState<ReconciliationResponse | null>(null);
  const [loanSummaries, setLoanSummaries] = useState<LoanSummaryResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredDay, setHoveredDay] = useState<DailyFlowPoint | null>(null);

  const loadDashboard = useCallback(async (range: { fromDate: string; toDate: string }) => {
    setLoading(true);
    setError(null);
    try {
      const txParams = new URLSearchParams({
        fromDate: range.fromDate,
        toDate: range.toDate,
      });
      const varParams = new URLSearchParams({
        fromDate: range.fromDate,
        toDate: range.toDate,
      });

      const [prods, txs, varRes, branches] = await Promise.all([
        apiRequest<Product[]>('/products?activeOnly=true'),
        apiRequest<StockTransaction[]>(`/transactions?${txParams.toString()}`),
        apiRequest<ReconciliationResponse>(`/variance/reconciliation?${varParams.toString()}`),
        apiRequest<LookupOption[]>('/lookups/branches'),
      ]);

      const loans = await Promise.all(
        branches.map((b) =>
          apiRequest<LoanSummaryResponse>(`/loans/summary?branchId=${b.id}`).catch(() => null)
        )
      );

      setProducts(prods);
      setTransactions(txs.filter((t) => t.status === 'POSTED'));
      setVariance(varRes);
      setLoanSummaries(loans.filter((l): l is LoanSummaryResponse => l !== null));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải dữ liệu biểu đồ.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(appliedRange);
  }, [appliedRange, loadDashboard]);

  const handleApplyFilter = (e: React.FormEvent) => {
    e.preventDefault();
    if (filterMode === 'MONTH') {
      setAppliedRange(getMonthRange(selectedMonth));
    } else {
      setAppliedRange({ fromDate, toDate });
    }
  };

  // 1. Inventory status breakdown
  const stockStats = useMemo(() => {
    const total = products.length;
    const inStock = products.filter((p) => p.stockStatus === 'IN_STOCK').length;
    const lowStock = products.filter((p) => p.stockStatus === 'LOW_STOCK').length;
    const outOfStock = products.filter((p) => p.stockStatus === 'OUT_OF_STOCK').length;
    return { total, inStock, lowStock, outOfStock };
  }, [products]);

  // 2. Transaction counts & daily trend
  const txStats = useMemo(() => {
    let stockInCount = 0;
    let stockOutCount = 0;
    let wasteCount = 0;
    const byDay = new Map<string, DailyFlowPoint>();

    for (const tx of transactions) {
      const d = tx.txDate;
      const point = byDay.get(d) ?? {
        date: d,
        label: d.slice(8, 10) + '/' + d.slice(5, 7),
        stockIn: 0,
        stockOut: 0,
        wasteOut: 0,
      };
      if (tx.type === 'STOCK_IN') {
        stockInCount++;
        point.stockIn++;
      } else if (tx.type === 'STOCK_OUT') {
        stockOutCount++;
        point.stockOut++;
      } else if (tx.type === 'WASTE_OUT') {
        wasteCount++;
        point.wasteOut++;
      }
      byDay.set(d, point);
    }

    const dailySeries = Array.from(byDay.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-15);

    return {
      total: transactions.length,
      stockInCount,
      stockOutCount,
      wasteCount,
      dailySeries,
    };
  }, [transactions]);

  // 3. Variance & top selling items
  const varianceStats = useMemo(() => {
    const rows = variance?.rows ?? [];
    const overCount = rows.filter((r) => r.evaluation === 'OVER_VARIANCE').length;
    const missingCount = rows.filter((r) => r.evaluation === 'MISSING_STOCK_OUT').length;
    const topLoss = rows
      .filter((r) => r.varianceBaseQty < 0)
      .sort((a, b) => a.varianceBaseQty - b.varianceBaseQty)
      .slice(0, 7);

    const sold = [...(variance?.soldSummary ?? [])]
      .sort((a, b) => b.soldQty - a.soldQty)
      .slice(0, 7);

    const totalSold = (variance?.soldSummary ?? []).reduce((sum, s) => sum + (s.soldQty || 0), 0);

    return { overCount, missingCount, topLoss, sold, totalSold };
  }, [variance]);

  // 4. Loan totals
  const loanStats = useMemo(() => {
    const activeItems = loanSummaries.reduce(
      (sum, b) => sum + b.items.filter((i) => i.remainingDebt > 0).length,
      0
    );
    return { activeItems };
  }, [loanSummaries]);

  // SVG Donut geometry
  const donutSegments = useMemo(() => {
    const total = Math.max(stockStats.total, 1);
    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    const items = [
      { label: 'Còn hàng', count: stockStats.inStock, color: '#1E7E45' },
      { label: 'Sắp hết', count: stockStats.lowStock, color: '#D97706' },
      { label: 'Hết hàng', count: stockStats.outOfStock, color: '#C62828' },
    ];
    let offset = 0;
    return items.map((item) => {
      const ratio = item.count / total;
      const length = ratio * circumference;
      const seg = { ...item, circumference, length, offset, pct: Math.round(ratio * 100) };
      offset += length;
      return seg;
    });
  }, [stockStats]);

  const maxDailyCount = useMemo(() => {
    let m = 1;
    for (const p of txStats.dailySeries) {
      m = Math.max(m, p.stockIn, p.stockOut, p.wasteOut);
    }
    return m;
  }, [txStats.dailySeries]);

  const maxLossAbs = useMemo(() => {
    return Math.max(1, ...varianceStats.topLoss.map((r) => Math.abs(r.varianceBaseQty)));
  }, [varianceStats.topLoss]);

  const maxSoldQty = useMemo(() => {
    return Math.max(1, ...varianceStats.sold.map((s) => s.soldQty));
  }, [varianceStats.sold]);

  return (
    <div className="space-y-4 lg:h-full lg:overflow-y-auto lg:pr-1">
      {/* Filter Bar */}
      <form
        onSubmit={handleApplyFilter}
        className="bg-white rounded-2xl border border-[#EAE2DC] p-3.5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center bg-[#FAF6F2] p-1 rounded-full border border-[#E6DDD8]">
            <button
              type="button"
              onClick={() => setFilterMode('MONTH')}
              className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                filterMode === 'MONTH' ? 'bg-[#4E342E] text-white' : 'text-[#5D4037]'
              }`}
            >
              Theo Tháng
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('RANGE')}
              className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                filterMode === 'RANGE' ? 'bg-[#4E342E] text-white' : 'text-[#5D4037]'
              }`}
            >
              Khoảng ngày
            </button>
          </div>

          {filterMode === 'MONTH' ? (
            <VietnameseMonthInput value={selectedMonth} onChange={setSelectedMonth} />
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <VietnameseDateInput value={fromDate} onChange={setFromDate} className="rounded-full" />
              <span className="text-[#8D6E63]">–</span>
              <VietnameseDateInput value={toDate} onChange={setToDate} className="rounded-full" />
            </div>
          )}

          <button
            type="submit"
            className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Xem biểu đồ</span>
          </button>
        </div>

        <div className="text-xs text-[#8D6E63]">
          Kỳ thống kê: <strong className="text-[#4E342E]">{formatDate(appliedRange.fromDate)}</strong> →{' '}
          <strong className="text-[#4E342E]">{formatDate(appliedRange.toDate)}</strong>
        </div>
      </form>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <CardsSkeleton count={4} />
      ) : (
        <>
          {/* Top 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Link
              to="/"
              className="bg-white rounded-2xl border border-[#EAE2DC] p-5 hover:border-[#C7B8AE] transition-colors"
            >
              <div className="flex items-center justify-between text-xs font-medium text-[#8D6E63]">
                <span>Tình trạng Kho tổng</span>
                <Boxes className="w-4 h-4 text-[#4E342E]" />
              </div>
              <p className="text-2xl font-bold text-[#2D1E1B] mt-2">{stockStats.total} mã</p>
              <p className="text-xs text-[#795548] mt-1">
                <span className="text-[#C62828] font-semibold">{stockStats.outOfStock} hết</span> •{' '}
                <span className="text-[#B4690E] font-semibold">{stockStats.lowStock} sắp hết</span>
              </p>
            </Link>

            <Link
              to="/transactions"
              className="bg-white rounded-2xl border border-[#EAE2DC] p-5 hover:border-[#C7B8AE] transition-colors"
            >
              <div className="flex items-center justify-between text-xs font-medium text-[#8D6E63]">
                <span>Phiếu kho trong kỳ</span>
                <FileText className="w-4 h-4 text-[#4E342E]" />
              </div>
              <p className="text-2xl font-bold text-[#2D1E1B] mt-2">{txStats.total} phiếu</p>
              <p className="text-xs text-[#795548] mt-1">
                Nhập: <strong>{txStats.stockInCount}</strong> • Xuất: <strong>{txStats.stockOutCount}</strong> • Hủy:{' '}
                <strong>{txStats.wasteCount}</strong>
              </p>
            </Link>

            <Link
              to="/variance"
              className="bg-white rounded-2xl border border-[#EAE2DC] p-5 hover:border-[#C7B8AE] transition-colors"
            >
              <div className="flex items-center justify-between text-xs font-medium text-[#8D6E63]">
                <span>Sản lượng bán &amp; Hao hụt</span>
                <AlertTriangle className="w-4 h-4 text-[#C62828]" />
              </div>
              <p className="text-2xl font-bold text-[#2D1E1B] mt-2">
                {formatNumber(varianceStats.totalSold)} món
              </p>
              <p className="text-xs text-[#795548] mt-1">
                <span className="text-[#C62828] font-semibold">{varianceStats.overCount} hao hụt cao</span> •{' '}
                <span className="text-[#E65100] font-semibold">{varianceStats.missingCount} thiếu xuất</span>
              </p>
            </Link>

            <Link
              to="/loans"
              className="bg-white rounded-2xl border border-[#EAE2DC] p-5 hover:border-[#C7B8AE] transition-colors"
            >
              <div className="flex items-center justify-between text-xs font-medium text-[#8D6E63]">
                <span>Mượn – Trả chi nhánh</span>
                <ArrowLeftRight className="w-4 h-4 text-[#4E342E]" />
              </div>
              <p className="text-2xl font-bold text-[#2D1E1B] mt-2">{loanStats.activeItems} mặt hàng</p>
              <p className="text-xs text-[#795548] mt-1">Đang có công nợ mượn giữa các chi nhánh</p>
            </Link>
          </div>

          {/* Row 2: Daily Trend Bar Chart + Inventory Donut Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Daily Trend Chart */}
            <div className="lg:col-span-8 bg-white rounded-2xl border border-[#EAE2DC] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#2D1E1B] flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#4E342E]" />
                    <span>Xu hướng lập phiếu Nhập – Xuất – Hủy theo ngày</span>
                  </h2>
                  <p className="text-xs text-[#8D6E63]">
                    Hiển thị tối đa 15 ngày có phát sinh gần nhất trong kỳ (rê chuột lên cột để xem chi tiết)
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold text-[#5D4037]">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#1E7E45]" /> Nhập kho
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#4E342E]" /> Xuất kho
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#C62828]" /> Xuất hủy
                  </span>
                </div>
              </div>

              {txStats.dailySeries.length === 0 ? (
                <div className="h-52 flex items-center justify-center text-xs text-[#8D6E63]">
                  Chưa có phiếu Nhập / Xuất / Hủy nào trong kỳ này.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="h-52 flex items-end gap-2 sm:gap-3 pt-4 pb-1 px-2 border-b border-[#EAE2DC] overflow-x-auto">
                    {txStats.dailySeries.map((pt) => {
                      const inH = Math.max(pt.stockIn > 0 ? 8 : 0, Math.round((pt.stockIn / maxDailyCount) * 150));
                      const outH = Math.max(pt.stockOut > 0 ? 8 : 0, Math.round((pt.stockOut / maxDailyCount) * 150));
                      const wasteH = Math.max(pt.wasteOut > 0 ? 8 : 0, Math.round((pt.wasteOut / maxDailyCount) * 150));
                      return (
                        <div
                          key={pt.date}
                          onMouseEnter={() => setHoveredDay(pt)}
                          onMouseLeave={() => setHoveredDay(null)}
                          className="flex-1 min-w-[38px] flex flex-col items-center gap-1.5 group cursor-pointer"
                        >
                          <div className="flex items-end justify-center gap-1 h-[154px]">
                            <div
                              style={{ height: `${inH}px` }}
                              className="w-2.5 sm:w-3 rounded-t bg-[#1E7E45] group-hover:opacity-80 transition-all"
                              title={`Nhập: ${pt.stockIn}`}
                            />
                            <div
                              style={{ height: `${outH}px` }}
                              className="w-2.5 sm:w-3 rounded-t bg-[#4E342E] group-hover:opacity-80 transition-all"
                              title={`Xuất: ${pt.stockOut}`}
                            />
                            <div
                              style={{ height: `${wasteH}px` }}
                              className="w-2.5 sm:w-3 rounded-t bg-[#C62828] group-hover:opacity-80 transition-all"
                              title={`Hủy: ${pt.wasteOut}`}
                            />
                          </div>
                          <span className="text-[10px] font-medium text-[#795548] whitespace-nowrap">
                            {pt.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="h-5 text-xs text-[#5D4037] flex items-center justify-between">
                    {hoveredDay ? (
                      <span>
                        Ngày <strong>{formatDate(hoveredDay.date)}</strong>: Nhập{' '}
                        <strong className="text-[#1E7E45]">{hoveredDay.stockIn}</strong> • Xuất{' '}
                        <strong className="text-[#4E342E]">{hoveredDay.stockOut}</strong> • Hủy{' '}
                        <strong className="text-[#C62828]">{hoveredDay.wasteOut}</strong> phiếu
                      </span>
                    ) : (
                      <span className="text-[#8D6E63]">Rê chuột vào từng ngày để xem số phiếu chi tiết.</span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Inventory Status Donut */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-[#EAE2DC] p-5 flex flex-col justify-between space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#2D1E1B] flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#4E342E]" />
                  <span>Tỷ lệ tình trạng Kho tổng</span>
                </h2>
                <p className="text-xs text-[#8D6E63]">Phân bổ trên {stockStats.total} mã đang kinh doanh</p>
              </div>

              <div className="flex items-center justify-center">
                <div className="relative w-36 h-36 flex items-center justify-center">
                  <svg viewBox="0 0 130 130" className="w-full h-full -rotate-90">
                    <circle cx="65" cy="65" r="52" fill="none" stroke="#F3ECE6" strokeWidth="16" />
                    {donutSegments.map((seg) =>
                      seg.count > 0 ? (
                        <circle
                          key={seg.label}
                          cx="65"
                          cy="65"
                          r="52"
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="16"
                          strokeDasharray={`${seg.length} ${seg.circumference - seg.length}`}
                          strokeDashoffset={-seg.offset}
                        />
                      ) : null
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-extrabold text-[#2D1E1B]">{stockStats.total}</span>
                    <span className="text-[10px] text-[#8D6E63]">mã hàng</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                {donutSegments.map((seg) => (
                  <div key={seg.label} className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[#5D4037] font-medium">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
                      {seg.label}
                    </span>
                    <span className="font-bold text-[#2D1E1B] tabular-nums">
                      {seg.count} mã ({seg.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Row 3: Top Variance Loss + Top Selling Menu Items */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Top Variance Loss */}
            <div className="bg-white rounded-2xl border border-[#EAE2DC] p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#2D1E1B] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#C62828]" />
                    <span>Top nguyên liệu hao hụt âm nhiều nhất</span>
                  </h2>
                  <p className="text-xs text-[#8D6E63]">Theo kết quả đối chiếu trong kỳ đang chọn</p>
                </div>
                <Link to="/variance" className="text-xs font-semibold text-[#4E342E] hover:underline">
                  Chi tiết →
                </Link>
              </div>

              {varianceStats.topLoss.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#8D6E63]">
                  Chưa có nguyên liệu nào bị hao hụt âm trong kỳ này.
                </div>
              ) : (
                <div className="space-y-3">
                  {varianceStats.topLoss.map((row) => {
                    const widthPct = Math.max(8, Math.round((Math.abs(row.varianceBaseQty) / maxLossAbs) * 100));
                    return (
                      <div key={row.productId} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#2D1E1B] truncate">
                            [{row.productCode}] {row.productName}
                          </span>
                          <span className="font-bold text-[#C62828] tabular-nums shrink-0">
                            {formatNumber(row.varianceBaseQty)} {row.baseUnit}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#FDECEC] overflow-hidden">
                          <div
                            style={{ width: `${widthPct}%` }}
                            className="h-full rounded-full bg-[#C62828]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Top Selling Menu Items */}
            <div className="bg-white rounded-2xl border border-[#EAE2DC] p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#2D1E1B] flex items-center gap-2">
                    <Coffee className="w-4 h-4 text-[#4E342E]" />
                    <span>Top món bán chạy nhất trong kỳ</span>
                  </h2>
                  <p className="text-xs text-[#8D6E63]">Tổng hợp từ sản lượng đã nhập / import Excel</p>
                </div>
                <Link to="/variance" className="text-xs font-semibold text-[#4E342E] hover:underline">
                  Chi tiết →
                </Link>
              </div>

              {varianceStats.sold.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#8D6E63]">
                  Chưa có dữ liệu món bán trong kỳ này.
                </div>
              ) : (
                <div className="space-y-3">
                  {varianceStats.sold.map((item) => {
                    const widthPct = Math.max(8, Math.round((item.soldQty / maxSoldQty) * 100));
                    return (
                      <div key={item.menuItemId} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#2D1E1B] truncate">{item.menuItemName}</span>
                          <span className="font-bold text-[#4E342E] tabular-nums shrink-0">
                            {formatNumber(item.soldQty)} {item.unit || 'ly'}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F3ECE6] overflow-hidden">
                          <div
                            style={{ width: `${widthPct}%` }}
                            className="h-full rounded-full bg-[#4E342E]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Row 4: Branch Loan Overview */}
          {loanSummaries.length > 0 && (
            <div className="bg-white rounded-2xl border border-[#EAE2DC] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#2D1E1B] flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-[#4E342E]" />
                  <span>Tổng quan Mượn – Trả theo chi nhánh</span>
                </h2>
                <Link to="/loans" className="text-xs font-semibold text-[#4E342E] hover:underline">
                  Mở sổ mượn trả →
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {loanSummaries.map((branch) => {
                  const active = branch.items.filter((i) => i.remainingDebt > 0);
                  return (
                    <div
                      key={branch.selectedBranchId}
                      className="rounded-xl border border-[#EAE2DC] bg-[#FAF8F6] p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#2D1E1B]">{branch.selectedBranchName}</span>
                        <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#DDD3CC] font-semibold text-[#4E342E]">
                          {active.length} mặt hàng đang nợ
                        </span>
                      </div>
                      {active.length === 0 ? (
                        <p className="text-[#8D6E63]">Không có công nợ tồn đọng.</p>
                      ) : (
                        <p className="text-[#5D4037] line-clamp-2">
                          {active
                            .slice(0, 4)
                            .map((i) => `${i.productName} (${formatNumber(i.remainingDebt)} ${i.unit})`)
                            .join(', ')}
                          {active.length > 4 ? ` và ${active.length - 4} món khác...` : ''}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
