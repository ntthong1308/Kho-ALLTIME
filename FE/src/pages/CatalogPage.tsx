import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Product } from '../types';
import { formatNumber } from '../utils/format';

interface ProductFormState {
  code: string;
  name: string;
  unit: string;
  baseUnit: string;
  conversionRate: string;
  allowableVariance: string;
  varianceUnit: string;
  minStock: string;
  currentStock: string;
  isActive: boolean;
}

const EMPTY_FORM: ProductFormState = {
  code: '',
  name: '',
  unit: 'Gói',
  baseUnit: 'Gram',
  conversionRate: '1000',
  allowableVariance: '0',
  varianceUnit: '%',
  minStock: '5',
  currentStock: '0',
  isActive: true,
};

export const CatalogPage: React.FC = () => {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchProducts = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<Product[]>('/products');
      setProducts(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải danh mục nguyên liệu.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const filtered = useMemo(() => {
    const q = appliedSearch.trim().toLowerCase();
    return products.filter(
      (p) => !q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)
    );
  }, [products, appliedSearch]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(search);
  };

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setShowFormModal(true);
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setForm({
      code: p.code,
      name: p.name,
      unit: p.unit,
      baseUnit: p.baseUnit ?? '',
      conversionRate: String(p.conversionRate),
      allowableVariance: String(p.allowableVariance),
      varianceUnit: '%',
      minStock: String(p.minStock),
      currentStock: String(p.currentStock),
      isActive: p.isActive,
    });
    setFormError(null);
    setShowFormModal(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        code: form.code.trim(),
        name: form.name.trim(),
        unit: form.unit.trim(),
        baseUnit: form.baseUnit.trim() || null,
        conversionRate: Number(form.conversionRate),
        allowableVariance: Number(form.allowableVariance),
        varianceUnit: form.varianceUnit.trim() || null,
        minStock: Number(form.minStock),
        ...(editingProduct ? {} : { currentStock: Number(form.currentStock || 0) }),
        isActive: form.isActive,
      };
      if (editingProduct) {
        await apiRequest<Product>(`/products/${editingProduct.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest<Product>('/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setShowFormModal(false);
      await fetchProducts(true);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Không thể lưu nguyên liệu.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (p: Product) => {
    if (!isAdmin) return;
    try {
      await apiRequest<Product>(`/products/${p.id}/toggle-active`, { method: 'PATCH' });
      await fetchProducts(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể đổi trạng thái.');
    }
  };

  const openDeleteModal = (p: Product) => {
    if (!isAdmin) return;
    setDeletingProduct(p);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingProduct || !isAdmin) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiRequest<void>(`/products/${deletingProduct.id}`, { method: 'DELETE' });
      const deletedLabel = `[${deletingProduct.code}] ${deletingProduct.name}`;
      setDeletingProduct(null);
      showSuccess(`Đã xóa nguyên liệu ${deletedLabel}.`);
      await fetchProducts(true);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể xóa nguyên liệu.';
      setDeleteError(msg);
      showError(msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5 lg:flex lg:flex-col lg:h-full lg:min-h-0 lg:space-y-4">
      {!isAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-amber-900">
          <Lock className="w-4 h-4 shrink-0 text-amber-700" />
          <span>
            Bạn đang đăng nhập với quyền <strong>STAFF</strong>: chỉ có thể xem danh mục. Chỉ tài khoản{' '}
            <strong>ADMIN</strong> mới được thêm, sửa, xóa hoặc bật/tắt kinh doanh.
          </span>
        </div>
      )}

      {/* Top Search & Action Bar (Hình 4) */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] p-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <form onSubmit={handleSearch} className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-[#8D6E63] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã hàng hoặc tên nguyên liệu..."
              className="w-full pl-9 pr-3 py-2 rounded-full border border-[#E6DDD8] bg-[#FAF8F6] text-xs focus:outline-none focus:bg-white focus:border-[#4E342E]"
            />
          </div>
          <button
            type="submit"
            className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold shadow-sm whitespace-nowrap cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Tìm kiếm</span>
          </button>
        </form>

        {isAdmin && (
          <div className="flex items-center gap-2">
            <button
              onClick={openCreateModal}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm nguyên liệu mới</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Catalog Table (Hình 4) */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden lg:flex-1 lg:min-h-0 lg:flex lg:flex-col">
        <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
          <table className="w-full text-sm text-left">
            <thead className="sticky top-0 z-10 bg-[#FAF6F2] border-b border-[#EAE2DC] text-xs text-[#795548]">
              <tr>
                <th className="px-4 py-3 font-semibold">Mã hàng</th>
                <th className="px-4 py-3 font-semibold">Tên nguyên liệu</th>
                <th className="px-4 py-3 font-semibold">ĐVT chính</th>
                <th className="px-4 py-3 font-semibold">Quy đổi cơ bản</th>
                <th className="px-4 py-3 font-semibold text-right">Định mức tối thiểu</th>
                <th className="px-4 py-3 font-semibold text-center">Trạng thái kinh doanh</th>
                {isAdmin && <th className="px-4 py-3 font-semibold text-center">Thao tác</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2ECE8]">
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="px-4 py-10 text-center text-[#8D6E63]">
                    Đang tải danh mục...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="px-4 py-10 text-center text-[#8D6E63]">
                    Chưa có nguyên liệu nào.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className={!p.isActive ? 'bg-gray-50/70 opacity-65' : 'hover:bg-[#FAF8F6]'}>
                    <td className="px-4 py-3.5 text-xs font-mono text-[#795548]">{p.code}</td>
                    <td className="px-4 py-3.5 font-semibold text-[#2D1E1B]">{p.name}</td>
                    <td className="px-4 py-3.5 text-[#5D4037]">{p.unit}</td>
                    <td className="px-4 py-3.5 text-[#5D4037]">
                      1 {p.unit} = {formatNumber(p.conversionRate, 4)} {p.baseUnit || p.unit}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-[#5D4037]">
                      {formatNumber(p.minStock)} {p.unit}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <button
                        type="button"
                        disabled={!isAdmin}
                        onClick={() => handleToggleActive(p)}
                        title={p.isActive ? 'Đang bán (nhấn để ngừng bán)' : 'Ngừng bán (nhấn để mở bán)'}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          p.isActive ? 'bg-[#4E342E]' : 'bg-[#D7CCC8]'
                        } ${isAdmin ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'}`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            p.isActive ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3.5 text-center">
                        <div className="inline-flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            title="Chỉnh sửa nguyên liệu"
                            className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#4E342E] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteModal(p)}
                            title="Xóa nguyên liệu"
                            className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-xl">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2D1E1B]">
                {editingProduct ? `Cập nhật ${editingProduct.code}` : 'Thêm nguyên liệu mới'}
              </h2>
              <button
                onClick={() => setShowFormModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-6 space-y-4">
              {formError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">Mã hàng *</label>
                  <input
                    type="text"
                    required
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                    placeholder="VD: AT78"
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">Tên nguyên liệu *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="VD: CÀ PHÊ HẠT ARABICA"
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">ĐVT chính *</label>
                  <input
                    type="text"
                    required
                    value={form.unit}
                    onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                    placeholder="Gói, Lon, Chai..."
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">ĐV pha chế</label>
                  <input
                    type="text"
                    value={form.baseUnit}
                    onChange={(e) => setForm((f) => ({ ...f, baseUnit: e.target.value }))}
                    placeholder="Gram, ml, Cái..."
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">Tỷ lệ quy đổi *</label>
                  <input
                    type="number"
                    required
                    min="0.0001"
                    step="any"
                    value={form.conversionRate}
                    onChange={(e) => setForm((f) => ({ ...f, conversionRate: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">
                    Ngưỡng hao hụt (%) *
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      required
                      min="0"
                      max="100"
                      step="any"
                      value={form.allowableVariance}
                      onChange={(e) => setForm((f) => ({ ...f, allowableVariance: e.target.value }))}
                      className="w-full pl-3 pr-8 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#795548]">
                      %
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">Đơn vị ngưỡng</label>
                  <input
                    type="text"
                    readOnly
                    value="%"
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] bg-[#FAF6F2] text-sm font-semibold text-[#795548]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">Định mức tối thiểu *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={form.minStock}
                    onChange={(e) => setForm((f) => ({ ...f, minStock: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                  />
                </div>
              </div>

              {!editingProduct && (
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">
                    Tồn kho ban đầu ({form.unit})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.currentStock}
                    onChange={(e) => setForm((f) => ({ ...f, currentStock: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] hover:bg-[#FAF6F2] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : 'Lưu nguyên liệu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (ADMIN only) */}
      {isAdmin && deletingProduct && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2D1E1B]">Xác nhận xóa nguyên liệu</h2>
              <button
                type="button"
                onClick={() => setDeletingProduct(null)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm text-[#4E342E]">
                Bạn có chắc muốn xóa nguyên liệu{' '}
                <strong>
                  [{deletingProduct.code}] {deletingProduct.name}
                </strong>{' '}
                khỏi danh mục không?
              </p>
              <p className="text-xs text-[#8D6E63]">
                Lưu ý: Chỉ xóa được nguyên liệu chưa từng phát sinh phiếu kho và chưa gắn vào công thức món. Nếu đã có lịch sử, hãy tắt trạng thái kinh doanh thay thế.
              </p>

              {deleteError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                  {deleteError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDeletingProduct(null)}
                  disabled={deleting}
                  className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                  className="px-5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {deleting ? 'Đang xóa...' : 'Xác nhận xóa'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
