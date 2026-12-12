import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Boxes, CheckCircle2, CupSoda, Pencil, Search, X } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { Product } from '../types';
import { formatNumber } from '../utils/format';

export const BarStockPage: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Adjust modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [newBarStock, setNewBarStock] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<Product[]>('/products?activeOnly=true');
      setProducts(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải dữ liệu kho pha chế.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const kpi = useMemo(() => {
    const total = products.length;
    const hasStock = products.filter((p) => (p.barStock ?? 0) > 0).length;
    const empty = total - hasStock;
    return { total, hasStock, empty };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) => !q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)
    );
  }, [products, search]);

  const openAdjustModal = (p: Product) => {
    setEditingProduct(p);
    setNewBarStock(String(p.barStock ?? 0));
  };

  const handleSaveAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest<Product>(`/products/${editingProduct.id}/bar-stock`, {
        method: 'PATCH',
        body: JSON.stringify({ barStock: Number(newBarStock) }),
      });
      setEditingProduct(null);
      await fetchProducts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể cập nhật tồn kho pha chế.');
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
            <span className="text-xs font-medium text-[#8D6E63]">Đang có ở quầy pha chế</span>
            <CheckCircle2 className="w-4 h-4 text-[#1E7E45]" />
          </div>
          <p className="text-2xl font-bold text-[#2D1E1B] mt-3">{kpi.hasStock} mã</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#EAE2DC] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#8D6E63]">Chưa xuất ra quầy</span>
            <CupSoda className="w-4 h-4 text-[#8D6E63]" />
          </div>
          <p className="text-2xl font-bold text-[#2D1E1B] mt-3">{kpi.empty} mã</p>
        </div>
      </div>

      {/* Info Strip */}
      <div className="bg-[#F3ECE6] border border-[#E6DDD8] rounded-xl px-4 py-2.5 text-xs text-[#4E342E]">
        Khi lập phiếu <strong>Xuất kho</strong>, nguyên liệu sẽ tự động chuyển từ <strong>Kho tổng</strong> sang{' '}
        <strong>Kho pha chế</strong>. Màn hình <strong>Đối chiếu Hao hụt</strong> sẽ lấy số liệu từ kho này.
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] p-3.5 flex items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#8D6E63] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo mã AT01 hoặc tên nguyên liệu..."
            className="w-full pl-9 pr-3 py-2 rounded-full border border-[#E6DDD8] bg-[#FAF8F6] text-xs focus:outline-none focus:bg-white focus:border-[#4E342E]"
          />
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-[#795548] text-xs">
              <tr>
                <th className="px-4 py-3 font-semibold">Mã hàng</th>
                <th className="px-4 py-3 font-semibold">Tên nguyên liệu</th>
                <th className="px-4 py-3 font-semibold">ĐVT kho</th>
                <th className="px-4 py-3 font-semibold text-right">Tồn kho tổng</th>
                <th className="px-4 py-3 font-semibold text-right">Tồn kho pha chế</th>
                <th className="px-4 py-3 font-semibold text-right">Quy đổi pha chế</th>
                {isAdmin && <th className="px-4 py-3 font-semibold text-center">Điều chỉnh</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2ECE8]">
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="px-4 py-10 text-center text-[#8D6E63]">
                    Đang tải dữ liệu kho pha chế...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="px-4 py-10 text-center text-[#8D6E63]">
                    Không tìm thấy nguyên liệu phù hợp.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const bar = p.barStock ?? 0;
                  const baseUnit = p.baseUnit || p.unit;
                  const converted = bar * (p.conversionRate || 1);
                  return (
                    <tr key={p.id} className="hover:bg-[#FAF8F6] transition-colors">
                      <td className="px-4 py-3.5 text-xs font-mono text-[#795548]">{p.code}</td>
                      <td className="px-4 py-3.5 font-semibold text-[#2D1E1B]">{p.name}</td>
                      <td className="px-4 py-3.5 text-[#5D4037]">{p.unit}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#795548]">
                        {formatNumber(p.currentStock)} {p.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-bold text-[#4E342E]">
                        {formatNumber(bar)} {p.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#5D4037]">
                        {formatNumber(converted, 2)} {baseUnit}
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
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2D1E1B]">
                Điều chỉnh Kho pha chế: {editingProduct.code}
              </h2>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAdjust} className="p-6 space-y-4">
              <div className="text-xs text-[#5D4037]">
                Nguyên liệu: <strong>{editingProduct.name}</strong>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">
                  Số lượng tồn kho pha chế ({editingProduct.unit})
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
                  onClick={() => setEditingProduct(null)}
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
