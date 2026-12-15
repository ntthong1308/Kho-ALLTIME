import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { TableRowsSkeleton } from '../components/Skeleton';
import type { Product, StockCardEntry, StockStatus } from '../types';
import { formatDate, formatNumber, TX_TYPE_LABELS } from '../utils/format';

const STATUS_BADGE: Record<StockStatus, { label: string; className: string }> = {
  IN_STOCK: {
    label: 'CÒN HÀNG',
    className: 'bg-[#EAF6EE] text-[#1E7E45]',
  },
  LOW_STOCK: {
    label: 'SẮP HẾT',
    className: 'bg-[#FEF3DC] text-[#B4690E]',
  },
  OUT_OF_STOCK: {
    label: 'HẾT HÀNG',
    className: 'bg-[#FDECEC] text-[#C62828]',
  },
};

export const InventoryPage: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StockStatus>('ALL');

  const [showOrderModal, setShowOrderModal] = useState(false);
  const [orderQuantities, setOrderQuantities] = useState<Record<number, number>>({});
  const [copiedNotice, setCopiedNotice] = useState(false);

  const [stockCardProduct, setStockCardProduct] = useState<Product | null>(null);
  const [stockCardEntries, setStockCardEntries] = useState<StockCardEntry[]>([]);
  const [stockCardLoading, setStockCardLoading] = useState(false);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<Product[]>('/products?activeOnly=true');
      setProducts(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải dữ liệu tồn kho.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const kpi = useMemo(() => {
    const total = products.length;
    const inStock = products.filter((p) => p.stockStatus === 'IN_STOCK').length;
    const lowStock = products.filter((p) => p.stockStatus === 'LOW_STOCK').length;
    const outOfStock = products.filter((p) => p.stockStatus === 'OUT_OF_STOCK').length;
    return { total, inStock, lowStock, outOfStock };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchesSearch =
        !q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'ALL' || p.stockStatus === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [products, search, statusFilter]);

  const orderSuggestionItems = useMemo(() => {
    return products
      .filter((p) => p.stockStatus === 'OUT_OF_STOCK' || p.stockStatus === 'LOW_STOCK')
      .sort((a, b) => {
        if (a.stockStatus !== b.stockStatus) {
          return a.stockStatus === 'OUT_OF_STOCK' ? -1 : 1;
        }
        return a.currentStock - b.currentStock;
      });
  }, [products]);

  const openOrderModal = () => {
    const initial: Record<number, number> = {};
    for (const item of orderSuggestionItems) {
      initial[item.id] = item.suggestedOrderQty;
    }
    setOrderQuantities(initial);
    setCopiedNotice(false);
    setShowOrderModal(true);
  };

  const openStockCard = async (product: Product) => {
    setStockCardProduct(product);
    setStockCardEntries([]);
    setStockCardLoading(true);
    try {
      const entries = await apiRequest<StockCardEntry[]>(`/products/${product.id}/stock-card`);
      setStockCardEntries(entries);
    } catch {
      setStockCardEntries([]);
    } finally {
      setStockCardLoading(false);
    }
  };

  const handleCopyOrder = async () => {
    const lines = orderSuggestionItems
      .filter((p) => (orderQuantities[p.id] ?? p.suggestedOrderQty) > 0)
      .map(
        (p, i) =>
          `${i + 1}. [${p.code}] ${p.name}: ${formatNumber(orderQuantities[p.id] ?? p.suggestedOrderQty)} ${p.unit}`
      );
    const text = `ĐƠN ĐẶT HÀNG NGUYÊN LIỆU\n${lines.join('\n')}`;
    await navigator.clipboard.writeText(text);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2500);
  };

  const exportInventoryCsv = () => {
    const headers = ['Ma hang', 'Ten nguyen lieu', 'DVT', 'Tong nhap', 'Tong xuat', 'Ton hien tai', 'Ton toi thieu', 'Trang thai'];
    const rows = filteredProducts.map((p) => [
      p.code,
      `"${p.name.replace(/"/g, '""')}"`,
      p.unit,
      p.totalIn,
      p.totalOut,
      p.currentStock,
      p.minStock,
      STATUS_BADGE[p.stockStatus].label,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ton-kho-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* 4 KPI Cards (Hình 3) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#EAE2DC] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#8D6E63]">Tổng mặt hàng</span>
            <Boxes className="w-4 h-4 text-[#8D6E63]" />
          </div>
          <p className="text-2xl font-bold text-[#2D1E1B] mt-3">{kpi.total} mã</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#EAE2DC] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#8D6E63]">Đang còn hàng</span>
            <CheckCircle2 className="w-4 h-4 text-[#1E7E45]" />
          </div>
          <p className="text-2xl font-bold text-[#2D1E1B] mt-3">{kpi.inStock} mã</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#EAE2DC] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#8D6E63]">Sắp hết hàng</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3DC] text-[#B4690E]">
              SẮP HẾT
            </span>
          </div>
          <p className="text-2xl font-bold text-[#2D1E1B] mt-3">{kpi.lowStock} mã</p>
        </div>

        <div className="bg-white rounded-2xl border border-[#EAE2DC] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#8D6E63]">Hết hàng</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FDECEC] text-[#C62828]">
              HẾT HÀNG
            </span>
          </div>
          <p className="text-2xl font-bold text-[#2D1E1B] mt-3">{kpi.outOfStock} mã</p>
        </div>
      </div>

      {/* Search + Filter Pills + Action Buttons (Hình 3) */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 flex-1 min-w-0">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#8D6E63] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã AT01 hoặc tên nguyên liệu..."
              className="w-full pl-9 pr-3 py-2 rounded-full border border-[#E6DDD8] bg-[#FAF8F6] text-xs focus:outline-none focus:bg-white focus:border-[#4E342E]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'ALL', label: 'Tất cả' },
                { key: 'IN_STOCK', label: 'Còn hàng' },
                { key: 'LOW_STOCK', label: 'Sắp hết' },
                { key: 'OUT_OF_STOCK', label: 'Hết hàng' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  statusFilter === tab.key
                    ? 'bg-[#4E342E] text-white'
                    : 'bg-[#FAF6F2] text-[#5D4037] hover:bg-[#EFE8E3]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openOrderModal}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#DDD3CC] bg-white hover:bg-[#FAF6F2] text-xs font-semibold text-[#4E342E] whitespace-nowrap cursor-pointer"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Gợi ý đặt hàng ({orderSuggestionItems.length} món)</span>
          </button>

          <button
            onClick={exportInventoryCsv}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#DDD3CC] bg-white hover:bg-[#FAF6F2] text-xs font-semibold text-[#4E342E] whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất Excel</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Inventory Table (Hình 3) */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[780px]">
            <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-[#795548] text-xs whitespace-nowrap">
              <tr>
                <th className="px-4 py-3 font-semibold">Mã hàng</th>
                <th className="px-4 py-3 font-semibold">Tên nguyên liệu</th>
                <th className="px-4 py-3 font-semibold">ĐVT</th>
                <th className="px-4 py-3 font-semibold text-right">Tổng nhập</th>
                <th className="px-4 py-3 font-semibold text-right">Tổng xuất</th>
                <th className="px-4 py-3 font-semibold text-right">Tồn hiện tại</th>
                <th className="px-4 py-3 font-semibold text-right">Tồn tối thiểu</th>
                <th className="px-4 py-3 font-semibold text-center">Trạng thái</th>
                <th className="px-4 py-3 font-semibold text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2ECE8]">
              {loading ? (
                <TableRowsSkeleton cols={9} rows={6} />
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-[#8D6E63]">
                    Không tìm thấy nguyên liệu phù hợp.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => {
                  const badge = STATUS_BADGE[p.stockStatus];
                  const rowHighlight =
                    p.stockStatus === 'OUT_OF_STOCK'
                      ? 'border-l-4 border-l-[#C62828] bg-[#FDECEC]/30 hover:bg-[#FDECEC]/50'
                      : p.stockStatus === 'LOW_STOCK'
                      ? 'border-l-4 border-l-[#B4690E] bg-[#FEF3DC]/35 hover:bg-[#FEF3DC]/55'
                      : 'hover:bg-[#FAF8F6]';
                  return (
                    <tr key={p.id} className={`${rowHighlight} transition-colors`}>
                      <td className="px-4 py-3.5 text-xs font-mono text-[#795548]">{p.code}</td>
                      <td className="px-4 py-3.5 font-semibold text-[#2D1E1B]">{p.name}</td>
                      <td className="px-4 py-3.5 text-[#5D4037]">{p.unit}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#5D4037]">
                        {formatNumber(p.totalIn)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#5D4037]">
                        {formatNumber(p.totalOut)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-bold text-[#2D1E1B]">
                        {formatNumber(p.currentStock)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#795548]">
                        {formatNumber(p.minStock)}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge.className}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <button
                          onClick={() => openStockCard(p)}
                          className="text-xs font-semibold text-[#4E342E] hover:underline cursor-pointer"
                        >
                          Xem thẻ kho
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

      {/* Order Suggestion Modal */}
      {showOrderModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-3xl max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#2D1E1B]">Gợi ý đặt hàng nguyên liệu</h2>
                <p className="text-xs text-[#8D6E63]">
                  Các nguyên liệu đang Sắp hết hoặc Hết hàng (chỉnh số lượng đặt trước khi sao chép)
                </p>
              </div>
              <button
                onClick={() => setShowOrderModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto overflow-x-auto flex-1">
              {orderSuggestionItems.length === 0 ? (
                <div className="py-10 text-center text-[#5D4037]">
                  Tất cả nguyên liệu đang ở mức tồn kho an toàn.
                </div>
              ) : (
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-xs text-[#795548]">
                    <tr>
                      <th className="px-3 py-2.5">Mã</th>
                      <th className="px-3 py-2.5">Tên nguyên liệu</th>
                      <th className="px-3 py-2.5 text-right">Tồn / Tối thiểu</th>
                      <th className="px-3 py-2.5 text-center">Trạng thái</th>
                      <th className="px-3 py-2.5 text-right">SL đề xuất đặt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE8]">
                    {orderSuggestionItems.map((p) => {
                      const badge = STATUS_BADGE[p.stockStatus];
                      return (
                        <tr key={p.id}>
                          <td className="px-3 py-2.5 font-mono text-xs text-[#795548]">{p.code}</td>
                          <td className="px-3 py-2.5 font-semibold">{p.name}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-[#5D4037]">
                            <strong>{formatNumber(p.currentStock)}</strong> / {formatNumber(p.minStock)} {p.unit}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${badge.className}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                step="0.5"
                                value={orderQuantities[p.id] ?? p.suggestedOrderQty}
                                onChange={(e) =>
                                  setOrderQuantities((prev) => ({
                                    ...prev,
                                    [p.id]: Number(e.target.value),
                                  }))
                                }
                                className="w-20 px-2 py-1 rounded-lg border border-[#DDD3CC] text-right font-semibold text-[#4E342E]"
                              />
                              <span className="text-xs text-[#795548] w-10 text-left">{p.unit}</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="px-4 sm:px-6 py-4 border-t border-[#EAE2DC] bg-[#FAF8F6] flex flex-wrap items-center justify-between gap-3 rounded-b-2xl">
              <div className="text-xs text-[#1E7E45] font-medium">
                {copiedNotice ? 'Đã sao chép đơn đặt hàng vào clipboard!' : ''}
              </div>
              {orderSuggestionItems.length > 0 && (
                <button
                  onClick={handleCopyOrder}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold cursor-pointer"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  <span>Sao chép đơn đặt hàng</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Stock Card Modal */}
      {stockCardProduct && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-4xl max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#2D1E1B]">
                  Thẻ kho: [{stockCardProduct.code}] {stockCardProduct.name}
                </h2>
                <p className="text-xs text-[#8D6E63]">
                  Tồn hiện tại: <strong>{formatNumber(stockCardProduct.currentStock)} {stockCardProduct.unit}</strong>
                </p>
              </div>
              <button
                onClick={() => setStockCardProduct(null)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto overflow-x-auto flex-1">
              {stockCardLoading ? (
                <div className="py-10 text-center text-[#8D6E63]">Đang tải thẻ kho...</div>
              ) : stockCardEntries.length === 0 ? (
                <div className="py-10 text-center text-[#8D6E63]">
                  Nguyên liệu này chưa có phát sinh xuất/nhập kho nào.
                </div>
              ) : (
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-xs text-[#795548]">
                    <tr>
                      <th className="px-3 py-2.5">Ngày</th>
                      <th className="px-3 py-2.5">Mã phiếu</th>
                      <th className="px-3 py-2.5">Loại phiếu</th>
                      <th className="px-3 py-2.5">Ca / Chi nhánh</th>
                      <th className="px-3 py-2.5">Người tạo</th>
                      <th className="px-3 py-2.5 text-right">Tồn trước</th>
                      <th className="px-3 py-2.5 text-right">Biến động</th>
                      <th className="px-3 py-2.5 text-right">Tồn sau</th>
                      <th className="px-3 py-2.5">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE8]">
                    {stockCardEntries.map((entry, idx) => (
                      <tr
                        key={`${entry.transactionId}-${idx}`}
                        className={entry.status === 'CANCELLED' ? 'opacity-50 line-through' : ''}
                      >
                        <td className="px-3 py-2.5 whitespace-nowrap">{formatDate(entry.txDate)}</td>
                        <td className="px-3 py-2.5 font-mono text-xs font-semibold text-[#4E342E]">
                          {entry.transactionCode}
                        </td>
                        <td className="px-3 py-2.5">{TX_TYPE_LABELS[entry.type] ?? entry.type}</td>
                        <td className="px-3 py-2.5 text-xs text-[#795548]">
                          {entry.shiftName || entry.branchName || '-'}
                        </td>
                        <td className="px-3 py-2.5">{entry.createdByName}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(entry.stockBefore)}</td>
                        <td
                          className={`px-3 py-2.5 text-right tabular-nums font-bold ${
                            entry.stockDelta >= 0 ? 'text-[#1E7E45]' : 'text-[#C62828]'
                          }`}
                        >
                          {entry.stockDelta >= 0 ? `+${formatNumber(entry.stockDelta)}` : formatNumber(entry.stockDelta)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                          {formatNumber(entry.stockAfter)}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-[#795548]">{entry.note || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
