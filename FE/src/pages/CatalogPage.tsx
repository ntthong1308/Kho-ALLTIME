import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  Lock,
  Pencil,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { Product, ProductImportResult, ProductImportRow } from '../types';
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

  const [showImportModal, setShowImportModal] = useState(false);
  const [csvRows, setCsvRows] = useState<ProductImportRow[]>([]);
  const [importResult, setImportResult] = useState<ProductImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<Product[]>('/products');
      setProducts(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải danh mục nguyên liệu.');
    } finally {
      setLoading(false);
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
      await fetchProducts();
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
      await fetchProducts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể đổi trạng thái.');
    }
  };

  const downloadCsvTemplate = () => {
    const header = 'code,name,unit,base_unit,conversion_rate,allowable_variance,variance_unit,min_stock,current_stock';
    const sample = 'AT78,TRÀ ĐEN LÁ ĐẶC BIỆT,Gói,Gram,500,50,Gram,4,10';
    const csv = '\uFEFF' + header + '\n' + sample + '\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mau-danh-muc-nguyen-lieu.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportResult(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      setImportError('File CSV cần có dòng tiêu đề và ít nhất 1 dòng dữ liệu.');
      return;
    }

    const parsed: ProductImportRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      if (cols.length < 3) continue;
      parsed.push({
        code: cols[0] || '',
        name: cols[1] || '',
        unit: cols[2] || '',
        baseUnit: cols[3] || null,
        conversionRate: Number(cols[4]) || 1,
        allowableVariance: Number(cols[5]) || 0,
        varianceUnit: cols[6] || cols[3] || null,
        minStock: Number(cols[7]) || 0,
        currentStock: Number(cols[8]) || 0,
        isActive: true,
      });
    }
    setCsvRows(parsed);
  };

  const handleImportSubmit = async () => {
    if (csvRows.length === 0) return;
    setImporting(true);
    setImportError(null);
    try {
      const res = await apiRequest<ProductImportResult>('/products/import', {
        method: 'POST',
        body: JSON.stringify({ rows: csvRows }),
      });
      setImportResult(res);
      await fetchProducts();
    } catch (err) {
      setImportError(err instanceof ApiError ? err.message : 'Lỗi import CSV.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {!isAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-amber-900">
          <Lock className="w-4 h-4 shrink-0 text-amber-700" />
          <span>
            Bạn đang đăng nhập với quyền <strong>STAFF</strong>: chỉ có thể xem danh mục. Chỉ tài khoản{' '}
            <strong>ADMIN</strong> mới được thêm, sửa, bật/tắt kinh doanh hoặc import CSV.
          </span>
        </div>
      )}

      {/* Top Search & Action Bar (Hình 4) */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] p-3.5 flex flex-wrap items-center justify-between gap-3">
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
              onClick={() => {
                setCsvRows([]);
                setImportResult(null);
                setImportError(null);
                setShowImportModal(true);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#DDD3CC] bg-white hover:bg-[#FAF6F2] text-xs font-semibold text-[#4E342E] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import dữ liệu đầu kỳ (CSV)</span>
            </button>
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
      <div className="bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-xs text-[#795548]">
              <tr>
                <th className="px-4 py-3 font-semibold">Mã hàng</th>
                <th className="px-4 py-3 font-semibold">Tên nguyên liệu</th>
                <th className="px-4 py-3 font-semibold">ĐVT chính</th>
                <th className="px-4 py-3 font-semibold">Quy đổi cơ bản</th>
                <th className="px-4 py-3 font-semibold text-right">Định mức tối thiểu</th>
                <th className="px-4 py-3 font-semibold text-center">Trạng thái kinh doanh</th>
                {isAdmin && <th className="px-4 py-3 font-semibold text-center">Chỉnh sửa</th>}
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
                        <button
                          onClick={() => openEditModal(p)}
                          title="Chỉnh sửa nguyên liệu"
                          className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#4E342E] cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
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

      {/* CSV Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-2xl">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2D1E1B]">Import dữ liệu đầu kỳ (CSV)</h2>
              <button
                onClick={() => setShowImportModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between bg-[#FAF6F2] border border-[#EAE2DC] rounded-xl p-3.5">
                <span className="text-xs text-[#5D4037]">
                  Cột CSV: <code className="font-mono">code,name,unit,base_unit,conversion_rate,allowable_variance,variance_unit,min_stock,current_stock</code>
                </span>
                <button
                  type="button"
                  onClick={downloadCsvTemplate}
                  className="flex items-center gap-1 text-xs font-semibold text-[#4E342E] hover:underline shrink-0 ml-3 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Tải file mẫu</span>
                </button>
              </div>

              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileChange}
                className="block w-full text-sm text-[#5D4037] file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-[#4E342E] file:text-white hover:file:bg-[#3E2723] cursor-pointer"
              />

              {importError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                  {importError}
                </div>
              )}

              {csvRows.length > 0 && (
                <div className="text-xs text-[#4E342E] bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                  Đã đọc được <strong>{csvRows.length}</strong> dòng nguyên liệu từ file CSV.
                </div>
              )}

              {importResult && (
                <div className="p-3.5 rounded-xl bg-[#EAF6EE] text-[#1E7E45] text-xs space-y-1">
                  <div>
                    Hoàn tất: Thêm mới <strong>{importResult.createdCount}</strong>, cập nhật{' '}
                    <strong>{importResult.updatedCount}</strong> nguyên liệu.
                  </div>
                  {importResult.errors.length > 0 && (
                    <div className="text-red-700">{importResult.errors.join(' | ')}</div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={csvRows.length === 0 || importing}
                  onClick={handleImportSubmit}
                  className="px-5 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {importing ? 'Đang import...' : 'Xác nhận Import'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
