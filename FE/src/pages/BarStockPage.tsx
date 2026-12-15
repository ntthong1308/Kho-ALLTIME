import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Boxes, Calendar, CheckCircle2, CupSoda, Pencil, Search, X } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { CardsSkeleton, TableRowsSkeleton } from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { BarStockMonthlyItem, Product } from '../types';
import { formatNumber } from '../utils/format';

export const BarStockPage: React.FC = () => {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const currentMonth = new Date().toISOString().slice(0, 7);
  const [monthInput, setMonthInput] = useState(currentMonth);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [items, setItems] = useState<BarStockMonthlyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  // Adjust modal
  const [editingItem, setEditingItem] = useState<BarStockMonthlyItem | null>(null);
  const [newBarStock, setNewBarStock] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<BarStockMonthlyItem[]>(
        `/products/bar-stock-monthly?month=${encodeURIComponent(selectedMonth)}`
      );
      setItems(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải dữ liệu kho pha chế.');
    } finally {
      setLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const monthParts = selectedMonth.split('-');
  const monthDisplay = monthParts.length === 2 ? `T${Number(monthParts[1])}/${monthParts[0]}` : selectedMonth;

  const kpi = useMemo(() => {
    const total = items.length;
    const activeInMonth = items.filter((p) => (p.monthlyInFromMain ?? 0) > 0).length;
    const hasBarStock = items.filter((p) => (p.barStock ?? 0) > 0).length;
    return { total, activeInMonth, hasBarStock };
  }, [items]);

  const filtered = useMemo(() => {
    const q = appliedSearch.trim().toLowerCase();
    return items.filter(
      (p) => !q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)
    );
  }, [items, appliedSearch]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput);
    setSelectedMonth(monthInput);
  };

  const openAdjustModal = (p: BarStockMonthlyItem) => {
    setEditingItem(p);
    setNewBarStock(String(p.barStock ?? 0));
  };

  const handleSaveAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest<Product>(`/products/${editingItem.id}/bar-stock`, {
        method: 'PATCH',
        body: JSON.stringify({ barStock: Number(newBarStock) }),
      });
      setEditingItem(null);
      showSuccess(`Đã cập nhật tồn pha chế cho ${editingItem.code}`);
      await fetchItems();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể cập nhật tồn kho pha chế.';
      setError(msg);
      showError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#EAE2DC] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#8D6E63]">Tổng mặt hàng</span>
            <Boxes className="w-4 h-4 text-[#8D6E63]" />
          </div>
          <p className="text-2xl font-bold text-[#2D1E1B] mt-3">{kpi.total} mã</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#EAE2DC] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#8D6E63]">Có xuất trong {monthDisplay}</span>
            <CheckCircle2 className="w-4 h-4 text-[#1E7E45]" />
          </div>
          <p className="text-2xl font-bold text-[#2D1E1B] mt-3">{kpi.activeInMonth} mã</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#EAE2DC] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#8D6E63]">Tồn pha chế hiện tại (cộng dồn)</span>
            <CupSoda className="w-4 h-4 text-[#8D6E63]" />
          </div>
          <p className="text-2xl font-bold text-[#2D1E1B] mt-3">{kpi.hasBarStock} mã</p>
        </div>
      </div>

      {/* Info Strip */}
      <div className="bg-[#F3ECE6] border border-[#E6DDD8] rounded-xl px-4 py-2.5 text-xs text-[#4E342E]">
        Khi lập phiếu <strong>Xuất kho</strong>, nguyên liệu tự động chuyển từ <strong>Kho tổng</strong> sang{' '}
        <strong>Kho pha chế</strong>. Chọn tháng để xem số lượng <strong>xuất riêng trong tháng</strong>,{' '}
        <strong>so sánh với tháng trước</strong> và <strong>cộng dồn đến cuối tháng</strong>.
      </div>

      {/* Filter & Search Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="bg-white rounded-2xl border border-[#EAE2DC] p-3.5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#8D6E63] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm theo mã AT01 hoặc tên nguyên liệu..."
            className="w-full pl-9 pr-3 py-2 rounded-full border border-[#E6DDD8] bg-[#FAF8F6] text-xs focus:outline-none focus:bg-white focus:border-[#4E342E]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="w-4 h-4 text-[#795548]" />
          <span className="text-xs font-semibold text-[#4E342E]">Tháng kiểm tra:</span>
          <input
            type="month"
            value={monthInput}
            onChange={(e) => setMonthInput(e.target.value)}
            className="px-3.5 py-1.5 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#2D1E1B] bg-white focus:outline-none focus:border-[#4E342E]"
          />
          <button
            type="submit"
            className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold shadow-sm whitespace-nowrap cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Tìm kiếm</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Mobile Card View (< md) */}
      <div className="md:hidden space-y-2.5">
        {loading ? (
          <CardsSkeleton count={4} />
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#EAE2DC] p-8 text-center text-xs text-[#8D6E63]">
            Không tìm thấy nguyên liệu phù hợp.
          </div>
        ) : (
          filtered.map((p) => {
            const baseUnit = p.baseUnit || p.unit;
            const rate = p.conversionRate || 1;
            const monthly = p.monthlyInFromMain ?? 0;
            const prevMonthly = p.prevMonthInFromMain ?? 0;
            const diff = monthly - prevMonthly;
            const cumulative = p.cumulativeUpToMonthEnd ?? 0;
            const bar = p.barStock ?? 0;

            return (
              <div
                key={p.id}
                className="bg-white rounded-2xl border border-[#EAE2DC] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[#FAF6F2] border border-[#E6DDD8] text-[#795548] mb-1">
                      {p.code}
                    </span>
                    <div className="font-bold text-sm text-[#2D1E1B]">{p.name}</div>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => openAdjustModal(p)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#DDD3CC] bg-white hover:bg-[#FAF6F2] text-xs font-semibold text-[#4E342E] shrink-0 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Sửa tồn</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-[#FAF8F6] rounded-xl p-3 border border-[#EFE8E3]">
                  <div>
                    <div className="text-[#8D6E63]">Xuất {monthDisplay}</div>
                    <div className="font-bold text-[#4E342E]">
                      {formatNumber(monthly)} {p.unit}
                    </div>
                    <div className="text-[11px] text-[#8D6E63]">
                      Trước: {formatNumber(prevMonthly)}
                      {diff !== 0 && (
                        <span className={diff > 0 ? ' text-[#1E7E45] font-semibold' : ' text-[#C62828] font-semibold'}>
                          {' '}({diff > 0 ? '+' : ''}{formatNumber(diff)})
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="text-[#8D6E63]">Cộng dồn cuối {monthDisplay}</div>
                    <div className="font-semibold text-[#2D1E1B]">
                      {formatNumber(cumulative)} {p.unit}
                    </div>
                    <div className="text-[11px] text-[#8D6E63]">
                      ({formatNumber(cumulative * rate, 2)} {baseUnit})
                    </div>
                  </div>

                  <div>
                    <div className="text-[#8D6E63]">Tồn pha chế hiện tại</div>
                    <div className="font-bold text-[#2D1E1B]">
                      {formatNumber(bar)} {p.unit}
                    </div>
                    <div className="text-[11px] text-[#8D6E63]">
                      ({formatNumber(bar * rate, 2)} {baseUnit})
                    </div>
                  </div>

                  <div>
                    <div className="text-[#8D6E63]">Tồn kho tổng</div>
                    <div className="font-semibold text-[#795548]">
                      {formatNumber(p.currentStock)} {p.unit}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop/Tablet Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[820px]">
            <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-[#795548] text-xs whitespace-nowrap">
              <tr>
                <th className="px-4 py-3 font-semibold">Mã hàng</th>
                <th className="px-4 py-3 font-semibold">Tên nguyên liệu</th>
                <th className="px-4 py-3 font-semibold">ĐVT kho</th>
                <th className="px-4 py-3 font-semibold text-right">Tồn kho tổng</th>
                <th className="px-4 py-3 font-semibold text-right">Xuất trong {monthDisplay}</th>
                <th className="px-4 py-3 font-semibold text-right">Cộng dồn đến cuối {monthDisplay}</th>
                <th className="px-4 py-3 font-semibold text-right">Tồn pha chế hiện tại</th>
                {isAdmin && <th className="px-4 py-3 font-semibold text-center">Điều chỉnh</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2ECE8]">
              {loading ? (
                <TableRowsSkeleton cols={isAdmin ? 8 : 7} rows={6} />
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="px-4 py-10 text-center text-[#8D6E63]">
                    Không tìm thấy nguyên liệu phù hợp.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const baseUnit = p.baseUnit || p.unit;
                  const rate = p.conversionRate || 1;
                  const monthly = p.monthlyInFromMain ?? 0;
                  const prevMonthly = p.prevMonthInFromMain ?? 0;
                  const diff = monthly - prevMonthly;
                  const cumulative = p.cumulativeUpToMonthEnd ?? 0;
                  const bar = p.barStock ?? 0;

                  return (
                    <tr key={p.id} className="hover:bg-[#FAF8F6] transition-colors">
                      <td className="px-4 py-3.5 text-xs font-mono text-[#795548]">{p.code}</td>
                      <td className="px-4 py-3.5 font-semibold text-[#2D1E1B]">{p.name}</td>
                      <td className="px-4 py-3.5 text-[#5D4037]">{p.unit}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#795548]">
                        {formatNumber(p.currentStock)} {p.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <div className="font-bold text-[#4E342E]">
                          {formatNumber(monthly)} {p.unit}
                        </div>
                        <div className="text-[11px] text-[#8D6E63]">
                          Tháng trước: {formatNumber(prevMonthly)} {p.unit}
                          {diff !== 0 && (
                            <span
                              className={`ml-1 font-semibold ${
                                diff > 0 ? 'text-[#1E7E45]' : 'text-[#C62828]'
                              }`}
                            >
                              ({diff > 0 ? '+' : ''}
                              {formatNumber(diff)})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <div className="font-semibold text-[#2D1E1B]">
                          {formatNumber(cumulative)} {p.unit}
                        </div>
                        <div className="text-[11px] text-[#8D6E63]">
                          ({formatNumber(cumulative * rate, 2)} {baseUnit})
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <div className="font-bold text-[#2D1E1B]">
                          {formatNumber(bar)} {p.unit}
                        </div>
                        <div className="text-[11px] text-[#8D6E63]">
                          ({formatNumber(bar * rate, 2)} {baseUnit})
                        </div>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => openAdjustModal(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#DDD3CC] hover:bg-[#FAF6F2] text-xs font-semibold text-[#4E342E] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Sửa tồn</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjust Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2D1E1B]">
                Điều chỉnh Kho pha chế: {editingItem.code}
              </h2>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAdjust} className="p-6 space-y-4">
              <div className="text-xs text-[#5D4037]">
                Nguyên liệu: <strong>{editingItem.name}</strong>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">
                  Số lượng tồn kho pha chế ({editingItem.unit})
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={newBarStock}
                  onChange={(e) => setNewBarStock(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-sm font-bold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-full bg-[#4E342E] text-white text-xs font-semibold cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : 'Lưu tồn pha chế'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
