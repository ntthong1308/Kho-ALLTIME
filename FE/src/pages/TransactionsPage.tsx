import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  ImagePlus,
  Minus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { VietnameseDateInput } from '../components/VietnameseDateInputs';
import { ImageLightbox } from '../components/ImageLightbox';
import { SecureImage } from '../components/SecureImage';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { LookupOption, Product, StockTransaction, TransactionType } from '../types';
import { formatDate, formatNumber, resolveMediaUrl, TX_TYPE_LABELS } from '../utils/format';
import { compressImageFile } from '../utils/imageCompress';

type ModeType = 'STOCK_OUT' | 'STOCK_IN' | 'STOCKTAKE' | 'WASTE_OUT';

const MODES: { key: ModeType; label: string; subtitle: string; submitLabel: string }[] = [
  {
    key: 'STOCK_OUT',
    label: 'XUẤT KHO',
    subtitle: 'Phiếu xuất kho theo ca và nhân viên phụ trách',
    submitLabel: 'LƯU PHIẾU XUẤT KHO',
  },
  {
    key: 'STOCK_IN',
    label: 'NHẬP KHO',
    subtitle: 'Nhập hàng mới từ nhà cung cấp vào kho tổng',
    submitLabel: 'LƯU PHIẾU NHẬP KHO',
  },
  {
    key: 'STOCKTAKE',
    label: 'KIỂM KÊ',
    subtitle: 'Nhập tồn thực tế để hệ thống tự tính chênh lệch điều chỉnh',
    submitLabel: 'LƯU PHIẾU KIỂM KÊ',
  },
  {
    key: 'WASTE_OUT',
    label: 'XUẤT HỦY',
    subtitle: 'Hủy hàng ở quầy pha chế theo ml / Gram hoặc ĐVT kho (trừ Kho pha chế)',
    submitLabel: 'LƯU PHIẾU XUẤT HỦY',
  },
];

interface DraftLine {
  product: Product;
  value: number;
  rawValue: string;
  wasteUnit?: 'BASE' | 'WAREHOUSE';
}

export const TransactionsPage: React.FC = () => {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const visibleModes = useMemo(
    () => MODES.filter((m) => isAdmin || m.key !== 'STOCKTAKE'),
    [isAdmin]
  );
  const [mode, setMode] = useState<ModeType>('STOCK_OUT');

  useEffect(() => {
    if (!isAdmin && mode === 'STOCKTAKE') {
      setMode('STOCK_OUT');
    }
  }, [isAdmin, mode]);

  const [products, setProducts] = useState<Product[]>([]);
  const [shifts, setShifts] = useState<LookupOption[]>([]);
  const [staffList, setStaffList] = useState<LookupOption[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<StockTransaction[]>([]);
  const [txPage, setTxPage] = useState(1);
  const TX_PAGE_SIZE = 10;

  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shiftId, setShiftId] = useState<string>('');
  const [staffName, setStaffName] = useState<string>('');
  const [note, setNote] = useState('');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [lines, setLines] = useState<DraftLine[]>([]);
  const [productQuery, setProductQuery] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Detail & Delete Popup
  const [detailTx, setDetailTx] = useState<StockTransaction | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{
    images: string[];
    index: number;
    title?: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [prods, shiftOpts, staffOpts, recent] = await Promise.all([
        apiRequest<Product[]>('/products?activeOnly=true'),
        apiRequest<LookupOption[]>('/lookups/shifts'),
        apiRequest<LookupOption[]>('/lookups/staff'),
        apiRequest<StockTransaction[]>('/transactions'),
      ]);
      setProducts(prods);
      setShifts(shiftOpts);
      setStaffList(staffOpts);
      setRecentTransactions(recent);
      setTxPage(1);

      if (shiftOpts.length > 0 && !shiftId) {
        setShiftId(String(shiftOpts[0].id));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải dữ liệu.');
    }
  }, [shiftId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const currentModeMeta = MODES.find((m) => m.key === mode)!;

  const availableProducts = useMemo(() => {
    const selectedIds = new Set(lines.map((l) => l.product.id));
    const q = productQuery.trim().toLowerCase();
    return products
      .filter((p) => !selectedIds.has(p.id))
      .filter((p) => !q || p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q))
      .slice(0, 10);
  }, [products, lines, productQuery]);

  const addProductLine = (product: Product) => {
    const hasBaseUnit = Boolean(product.baseUnit && product.conversionRate > 1);
    const initialVal = mode === 'STOCKTAKE' ? product.currentStock : 1;
    setLines((prev) => [
      ...prev,
      {
        product,
        value: initialVal,
        rawValue: String(initialVal),
        wasteUnit: hasBaseUnit ? 'BASE' : 'WAREHOUSE',
      },
    ]);
    setProductQuery('');
    setShowDropdown(false);
    setSuccessMsg(null);
  };

  const updateLineValue = (productId: number, nextVal: number) => {
    const safeVal = Number.isNaN(nextVal) ? 0 : Math.max(0, Math.round(nextVal * 1000) / 1000);
    setLines((prev) =>
      prev.map((l) =>
        l.product.id === productId ? { ...l, value: safeVal, rawValue: String(safeVal) } : l
      )
    );
  };

  const handleLineInputChange = (productId: number, rawInput: string) => {
    if (rawInput === '') {
      setLines((prev) =>
        prev.map((l) => (l.product.id === productId ? { ...l, value: 0, rawValue: '' } : l))
      );
      return;
    }
    const cleaned =
      rawInput.length > 1 && rawInput.startsWith('0') && !rawInput.startsWith('0.')
        ? rawInput.replace(/^0+(?=\d)/, '')
        : rawInput;
    const parsed = Number(cleaned);
    if (Number.isNaN(parsed) || parsed < 0) return;
    setLines((prev) =>
      prev.map((l) =>
        l.product.id === productId ? { ...l, value: parsed, rawValue: cleaned } : l
      )
    );
  };

  const updateLineWasteUnit = (productId: number, nextUnit: 'BASE' | 'WAREHOUSE') => {
    setLines((prev) =>
      prev.map((l) => (l.product.id === productId ? { ...l, wasteUnit: nextUnit } : l))
    );
  };

  const removeLine = (productId: number) => {
    setLines((prev) => prev.filter((l) => l.product.id !== productId));
  };

  const getWarehouseQty = useCallback(
    (line: DraftLine): number => {
      if (mode === 'WASTE_OUT' && line.wasteUnit === 'BASE') {
        const rate = line.product.conversionRate > 0 ? line.product.conversionRate : 1;
        return Math.round((line.value / rate) * 1000) / 1000;
      }
      return line.value;
    },
    [mode]
  );

  const computeAfterStock = (line: DraftLine): number => {
    if (mode === 'WASTE_OUT') {
      const curBar = line.product.barStock ?? 0;
      return Math.max(0, curBar - getWarehouseQty(line));
    }
    const cur = line.product.currentStock;
    if (mode === 'STOCK_IN') return cur + line.value;
    if (mode === 'STOCK_OUT') return cur - line.value;
    return line.value;
  };

  const hasOverStock = useMemo(() => {
    if (mode === 'STOCK_OUT') {
      return lines.some((l) => computeAfterStock(l) < 0 || l.value <= 0);
    }
    if (mode === 'WASTE_OUT') {
      return lines.some((l) => getWarehouseQty(l) <= 0);
    }
    return false;
  }, [lines, mode, getWarehouseQty]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setError(null);
    setUploadingImage(true);
    try {
      const uploadedUrls = await Promise.all(
        Array.from(files).map(async (rawFile) => {
          const compressed = await compressImageFile(rawFile);
          const formData = new FormData();
          formData.append('file', compressed);
          const res = await apiRequest<{ url: string }>('/uploads', {
            method: 'POST',
            body: formData,
          });
          return res.url;
        })
      );
      setImageUrls((prev) => [...prev, ...uploadedUrls]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải lên hình ảnh.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const removeUploadedImage = (idxToRemove: number) => {
    setImageUrls((prev) => prev.filter((_, idx) => idx !== idxToRemove));
  };

  const handleReset = () => {
    setLines([]);
    setStaffName('');
    setNote('');
    setImageUrls([]);
    setError(null);
    setSuccessMsg(null);
  };

  const handleSubmit = async () => {
    setError(null);
    setSuccessMsg(null);

    if (lines.length === 0) {
      setError('Vui lòng thêm ít nhất 1 nguyên liệu vào phiếu.');
      return;
    }
    if (imageUrls.length === 0) {
      setError('Vui lòng đính kèm ít nhất 1 hình ảnh minh chứng trước khi tạo phiếu.');
      return;
    }
    if (mode === 'STOCK_OUT' && !shiftId) {
      setError('Phiếu xuất kho bắt buộc chọn Ca làm việc.');
      return;
    }
    if ((mode === 'WASTE_OUT' || mode === 'STOCKTAKE') && !note.trim()) {
      setError('Vui lòng nhập Lý do / Ghi chú bắt buộc.');
      return;
    }
    if (hasOverStock) {
      setError('Có nguyên liệu xuất vượt quá tồn kho hiện tại. Vui lòng kiểm tra lại.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiRequest<StockTransaction>('/transactions', {
        method: 'POST',
        body: JSON.stringify({
          type: mode as TransactionType,
          txDate,
          shiftId: shiftId ? Number(shiftId) : null,
          staffName: staffName.trim() || null,
          note: note.trim() || null,
          imageUrls,
          items: lines.map((l) => ({
            productId: l.product.id,
            quantity: getWarehouseQty(l),
          })),
        }),
      });
      const msg = `Đã lưu phiếu ${created.code} thành công!`;
      setSuccessMsg(msg);
      showSuccess(msg);
      setLines([]);
      setStaffName('');
      setNote('');
      setImageUrls([]);
      await loadData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể lưu phiếu kho.';
      setError(msg);
      showError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const openDetailModal = (tx: StockTransaction) => {
    setDetailTx(tx);
    setConfirmDelete(false);
    setModalError(null);
  };

  const handleDeleteTransaction = async () => {
    if (!detailTx) return;
    setDeleting(true);
    setModalError(null);
    try {
      await apiRequest(`/transactions/${detailTx.id}`, { method: 'DELETE' });
      const deletedCode = detailTx.code;
      setDetailTx(null);
      const msg = `Đã xóa phiếu ${deletedCode} và hoàn lại tồn kho trước đó!`;
      setSuccessMsg(msg);
      showSuccess(msg);
      await loadData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể xóa phiếu.';
      setModalError(msg);
      showError(msg);
    } finally {
      setDeleting(false);
    }
  };

  const detailImageList = useMemo(() => {
    if (!detailTx) return [];
    const urls = detailTx.imageUrls && detailTx.imageUrls.length > 0
      ? detailTx.imageUrls
      : detailTx.imageUrl
      ? [detailTx.imageUrl]
      : [];
    return urls.map((u) => resolveMediaUrl(u)).filter((u): u is string => Boolean(u));
  }, [detailTx]);

  return (
    <div className="space-y-5 lg:h-full lg:overflow-y-auto lg:pr-1">
      {/* Mode Tabs: XUẤT KHO, NHẬP KHO, KIỂM KÊ (ADMIN), XUẤT HỦY */}
      <div className="grid grid-cols-2 sm:inline-flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-[#EAE2DC] w-full sm:w-auto">
        {visibleModes.map((m) => (
          <button
            key={m.key}
            onClick={() => {
              setMode(m.key);
              setError(null);
              setSuccessMsg(null);
              if (m.key === 'STOCKTAKE') {
                setLines((prev) =>
                  prev.map((l) => ({
                    ...l,
                    value: l.product.currentStock,
                    rawValue: String(l.product.currentStock),
                  }))
                );
              }
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold tracking-wide transition-colors cursor-pointer ${
              mode === m.key
                ? 'bg-[#4E342E] text-white shadow-sm'
                : 'text-[#5D4037] hover:bg-[#FAF6F2]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="px-4 py-3 rounded-xl bg-[#EAF6EE] border border-emerald-200 text-[#1E7E45] text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* 2-Column Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Thông tin phiếu */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-[#EAE2DC] p-5 space-y-4 h-fit">
          <div className="border-b border-[#EFE8E3] pb-3">
            <h2 className="text-base font-bold text-[#2D1E1B]">Thông tin phiếu</h2>
            <p className="text-xs text-[#8D6E63] mt-0.5">{currentModeMeta.subtitle}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4E342E] mb-1.5">Ngày lập phiếu</label>
            <VietnameseDateInput
              value={txDate}
              onChange={setTxDate}
              className="w-full rounded-xl text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4E342E] mb-1.5">
              Ca làm việc {mode === 'STOCK_OUT' ? '*' : ''}
            </label>
            <select
              value={shiftId}
              onChange={(e) => setShiftId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-sm bg-white focus:outline-none focus:border-[#4E342E]"
            >
              <option value="">-- Không chọn ca --</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4E342E] mb-1.5">
              Nhân viên thực hiện
            </label>
            <input
              type="text"
              list="staff-suggestions"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Nhập tên nhân viên thực hiện..."
              className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-sm bg-white focus:outline-none focus:border-[#4E342E]"
            />
            <datalist id="staff-suggestions">
              {staffList.map((u) => (
                <option key={u.id} value={u.name} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4E342E] mb-1.5">
              Lý do / Ghi chú {(mode === 'WASTE_OUT' || mode === 'STOCKTAKE') ? '*' : ''}
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                mode === 'WASTE_OUT'
                  ? 'Bắt buộc nhập lý do hỏng / vỡ / hết hạn...'
                  : mode === 'STOCKTAKE'
                  ? 'Bắt buộc nhập lý do chênh lệch kiểm kê...'
                  : 'Ví dụ: Xuất nguyên liệu bổ sung quầy pha chế đầu ca...'
              }
              className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-sm focus:outline-none focus:border-[#4E342E]"
            />
          </div>

          {/* Required Multiple Images Attachment */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#4E342E]">
                Hình ảnh minh chứng * ({imageUrls.length} ảnh)
              </label>
              {imageUrls.length > 0 && (
                <label className="text-[11px] font-semibold text-[#4E342E] hover:underline cursor-pointer">
                  + Thêm ảnh
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingImage}
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {imageUrls.length === 0 ? (
              <label className="flex flex-col items-center justify-center gap-1.5 px-4 py-4 rounded-xl border-2 border-dashed border-[#D7CCC8] bg-[#FAF8F6] hover:bg-[#F5EFEA] cursor-pointer transition-colors text-center">
                <ImagePlus className="w-6 h-6 text-[#6D4C41]" />
                <span className="text-xs font-semibold text-[#4E342E]">
                  {uploadingImage ? 'Đang tải ảnh lên...' : 'Chọn nhiều hình ảnh đính kèm'}
                </span>
                <span className="text-[11px] text-[#8D6E63]">
                  Bắt buộc có ít nhất 1 hình mới được tạo phiếu (PNG, JPG)
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingImage}
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {imageUrls.map((url, idx) => {
                    const resolved = resolveMediaUrl(url);
                    if (!resolved) return null;
                    const allResolved = imageUrls
                      .map((u) => resolveMediaUrl(u))
                      .filter((u): u is string => Boolean(u));
                    return (
                      <div
                        key={`${url}-${idx}`}
                        className="relative group rounded-xl border border-[#DDD3CC] overflow-hidden bg-[#FAF8F6]"
                      >
                        <SecureImage
                          src={resolved}
                          alt={`Ảnh ${idx + 1}`}
                          className="w-full h-24 object-cover"
                          onClick={() =>
                            setLightbox({
                              images: allResolved,
                              index: idx,
                              title: 'Ảnh minh chứng',
                            })
                          }
                        />
                        <button
                          type="button"
                          onClick={() => removeUploadedImage(idx)}
                          title="Xóa ảnh này"
                          className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white hover:bg-red-700 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
                {uploadingImage && (
                  <div className="text-[11px] text-[#8D6E63]">Đang tải thêm ảnh lên...</div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Chi tiết nguyên liệu */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#EAE2DC] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#2D1E1B]">Chi tiết nguyên liệu</h2>
            <span className="text-xs font-medium text-[#8D6E63]">
              {lines.length} mặt hàng đã chọn
            </span>
          </div>

          {/* Search Dropdown */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#8D6E63] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={productQuery}
              onFocus={() => setShowDropdown(true)}
              onChange={(e) => {
                setProductQuery(e.target.value);
                setShowDropdown(true);
              }}
              placeholder="Gõ mã AT hoặc tên nguyên liệu để thêm..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E6DDD8] text-sm focus:outline-none focus:bg-white focus:border-[#4E342E]"
            />
            {showDropdown && availableProducts.length > 0 && (
              <div className="absolute z-20 mt-1 w-full bg-white rounded-xl border border-[#EAE2DC] shadow-lg max-h-60 overflow-y-auto divide-y divide-[#F2ECE8]">
                {availableProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addProductLine(p)}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#FAF6F2] flex items-center justify-between text-sm cursor-pointer"
                  >
                    <div>
                      <span className="font-mono text-xs font-bold text-[#4E342E] mr-2">
                        {p.code}
                      </span>
                      <span className="font-medium text-[#2D1E1B]">{p.name}</span>
                    </div>
                    <span className="text-xs text-[#8D6E63]">
                      {mode === 'WASTE_OUT' ? 'Tồn pha chế:' : 'Tồn:'}{' '}
                      <strong>
                        {formatNumber(mode === 'WASTE_OUT' ? p.barStock ?? 0 : p.currentStock)}
                      </strong>{' '}
                      {p.unit}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mobile Card View (< md): thao tác sửa số lượng & xóa không cần kéo ngang */}
          <div className="md:hidden space-y-2.5">
            {lines.length === 0 ? (
              <div className="border border-[#EAE2DC] rounded-xl px-4 py-8 text-center text-xs text-[#8D6E63]">
                Tìm kiếm và chọn nguyên liệu ở ô phía trên để thêm vào phiếu.
              </div>
            ) : (
              lines.map((line) => {
                const after = computeAfterStock(line);
                const overStock = mode === 'STOCK_OUT' && after < 0;
                return (
                  <div
                    key={line.product.id}
                    className={`rounded-xl border p-3.5 space-y-3 ${
                      overStock
                        ? 'border-[#C62828] bg-[#FDECEC]/60'
                        : 'border-[#EAE2DC] bg-[#FAF8F6]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="inline-block font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-white border border-[#E6DDD8] text-[#4E342E] mb-1">
                          {line.product.code}
                        </span>
                        <div className="font-semibold text-sm text-[#2D1E1B] leading-snug">
                          {line.product.name}
                        </div>
                        {overStock && (
                          <div className="flex items-center gap-1 text-[11px] font-semibold text-[#C62828] mt-1">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>Vượt quá tồn kho!</span>
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLine(line.product.id)}
                        title="Xóa nguyên liệu"
                        className="p-2 rounded-lg text-[#C62828] bg-white border border-red-200 hover:bg-red-50 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#5D4037] bg-white rounded-lg px-3 py-2 border border-[#EFE8E3]">
                      <div>
                        {mode === 'WASTE_OUT' ? 'Tồn pha chế:' : 'Tồn hiện tại:'}{' '}
                        <strong className="text-[#2D1E1B]">
                          {formatNumber(
                            mode === 'WASTE_OUT' ? line.product.barStock ?? 0 : line.product.currentStock
                          )}{' '}
                          {line.product.unit}
                        </strong>
                      </div>
                      <div>
                        Sau phiếu:{' '}
                        <strong className={overStock ? 'text-[#C62828]' : 'text-[#1E7E45]'}>
                          {formatNumber(after)} {line.product.unit}
                        </strong>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#4E342E]">
                          {mode === 'STOCKTAKE' ? 'Tồn thực tế' : 'Số lượng'}
                        </span>
                        {mode === 'WASTE_OUT' && line.product.baseUnit && line.product.conversionRate > 1 ? (
                          <select
                            value={line.wasteUnit || 'BASE'}
                            onChange={(e) =>
                              updateLineWasteUnit(line.product.id, e.target.value as 'BASE' | 'WAREHOUSE')
                            }
                            className="px-2 py-1 rounded-lg border border-[#DDD3CC] bg-white text-xs font-semibold text-[#4E342E]"
                          >
                            <option value="BASE">{line.product.baseUnit}</option>
                            <option value="WAREHOUSE">{line.product.unit}</option>
                          </select>
                        ) : (
                          <span className="text-xs text-[#795548]">({line.product.unit})</span>
                        )}
                      </div>
                      <div
                        className={`inline-flex items-center rounded-xl border bg-white ${
                          overStock ? 'border-[#C62828]' : 'border-[#DDD3CC]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => updateLineValue(line.product.id, line.value - 1)}
                          className="px-3 py-2 text-[#5D4037] hover:bg-[#FAF6F2] cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={line.rawValue}
                          onChange={(e) =>
                            handleLineInputChange(line.product.id, e.target.value)
                          }
                          className={`w-16 text-center text-sm font-bold focus:outline-none ${
                            overStock ? 'text-[#C62828]' : 'text-[#2D1E1B]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => updateLineValue(line.product.id, line.value + 1)}
                          className="px-3 py-2 text-[#5D4037] hover:bg-[#FAF6F2] cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop/Tablet Lines Table (md+) */}
          <div className="hidden md:block border border-[#EAE2DC] rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[680px]">
              <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-xs text-[#795548] whitespace-nowrap">
                <tr>
                  <th className="px-3.5 py-2.5">Mã</th>
                  <th className="px-3.5 py-2.5">Tên hàng</th>
                  <th className="px-3.5 py-2.5 text-right">
                    {mode === 'WASTE_OUT' ? 'Tồn pha chế' : 'Tồn hiện tại'}
                  </th>
                  <th className="px-3.5 py-2.5 text-center">
                    {mode === 'STOCKTAKE' ? 'Tồn thực tế' : 'Số lượng'}
                  </th>
                  <th className="px-3.5 py-2.5 text-right">Tồn sau phiếu</th>
                  <th className="px-3.5 py-2.5">ĐVT</th>
                  <th className="px-3.5 py-2.5 text-center">Xóa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2ECE8]">
                {lines.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-xs text-[#8D6E63]">
                      Tìm kiếm và chọn nguyên liệu ở ô phía trên để thêm vào phiếu.
                    </td>
                  </tr>
                ) : (
                  lines.map((line) => {
                    const after = computeAfterStock(line);
                    const overStock = mode === 'STOCK_OUT' && after < 0;
                    const warehouseQty = getWarehouseQty(line);
                    const hasBaseToggle =
                      mode === 'WASTE_OUT' &&
                      Boolean(line.product.baseUnit && line.product.conversionRate > 1);
                    return (
                      <tr
                        key={line.product.id}
                        className={overStock ? 'bg-[#FDECEC]/60' : 'hover:bg-[#FAF8F6]'}
                      >
                        <td className="px-3.5 py-3 font-mono text-xs text-[#795548]">
                          {line.product.code}
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="font-semibold text-[#2D1E1B]">{line.product.name}</div>
                          {overStock && (
                            <div className="flex items-center gap-1 text-[11px] font-semibold text-[#C62828] mt-0.5">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Vượt quá tồn kho!</span>
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-3 text-right tabular-nums text-[#5D4037]">
                          {formatNumber(
                            mode === 'WASTE_OUT' ? line.product.barStock ?? 0 : line.product.currentStock
                          )}
                        </td>
                        <td className="px-3.5 py-3 text-center">
                          <div
                            className={`inline-flex items-center rounded-lg border bg-white ${
                              overStock ? 'border-[#C62828]' : 'border-[#DDD3CC]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => updateLineValue(line.product.id, line.value - 1)}
                              className="px-2 py-1 text-[#5D4037] hover:bg-[#FAF6F2] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={line.rawValue}
                              onChange={(e) =>
                                handleLineInputChange(line.product.id, e.target.value)
                              }
                              className={`w-14 text-center text-sm font-bold focus:outline-none ${
                                overStock ? 'text-[#C62828]' : 'text-[#2D1E1B]'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => updateLineValue(line.product.id, line.value + 1)}
                              className="px-2 py-1 text-[#5D4037] hover:bg-[#FAF6F2] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                        <td
                          className={`px-3.5 py-3 text-right tabular-nums font-bold ${
                            overStock ? 'text-[#C62828]' : 'text-[#2D1E1B]'
                          }`}
                        >
                          {formatNumber(after)}
                        </td>
                        <td className="px-3.5 py-3 text-[#5D4037]">
                          {hasBaseToggle ? (
                            <div className="space-y-0.5">
                              <select
                                value={line.wasteUnit || 'BASE'}
                                onChange={(e) =>
                                  updateLineWasteUnit(
                                    line.product.id,
                                    e.target.value as 'BASE' | 'WAREHOUSE'
                                  )
                                }
                                className="px-2 py-1 rounded-lg border border-[#DDD3CC] bg-white text-xs font-semibold text-[#4E342E]"
                              >
                                <option value="BASE">{line.product.baseUnit}</option>
                                <option value="WAREHOUSE">{line.product.unit}</option>
                              </select>
                              {line.wasteUnit !== 'WAREHOUSE' && (
                                <div className="text-[11px] text-[#8D6E63]">
                                  ≈ {formatNumber(warehouseQty, 3)} {line.product.unit}
                                </div>
                              )}
                            </div>
                          ) : (
                            line.product.unit
                          )}
                        </td>
                        <td className="px-3.5 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => removeLine(line.product.id)}
                            className="p-1.5 rounded-lg text-[#8D6E63] hover:text-[#C62828] hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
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
      </div>

      {/* Bottom Action Bar */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs text-[#8D6E63]">
          {imageUrls.length === 0 && lines.length > 0 ? (
            <span className="text-amber-700 font-medium">
              * Vui lòng đính kèm ít nhất 1 hình ảnh ở mục Thông tin phiếu để bật nút Lưu phiếu.
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-2 text-xs font-semibold text-[#5D4037] hover:text-[#2D1E1B] cursor-pointer"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            disabled={submitting || uploadingImage || lines.length === 0 || imageUrls.length === 0 || hasOverStock}
            onClick={handleSubmit}
            className="px-6 py-2.5 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-bold tracking-wider uppercase shadow-sm disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'ĐANG LƯU...' : currentModeMeta.submitLabel}
          </button>
        </div>
      </div>

      {/* Recent Transactions Paginated (10 per page) */}
      {recentTransactions.length > 0 && (() => {
        const totalTxPages = Math.max(1, Math.ceil(recentTransactions.length / TX_PAGE_SIZE));
        const safePage = Math.min(txPage, totalTxPages);
        const startIdx = (safePage - 1) * TX_PAGE_SIZE;
        const paginatedTransactions = recentTransactions.slice(startIdx, startIdx + TX_PAGE_SIZE);
        return (
          <div className="bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EAE2DC] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[#2D1E1B]">Danh sách phiếu kho</h3>
                <span className="px-2 py-0.5 rounded-full bg-[#FAF6F2] border border-[#EAE2DC] text-[11px] font-semibold text-[#795548]">
                  {recentTransactions.length} phiếu
                </span>
              </div>
              {totalTxPages > 1 && (
                <span className="text-xs text-[#8D6E63]">
                  Trang {safePage} / {totalTxPages}
                </span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left min-w-[760px]">
                <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-[#795548] whitespace-nowrap">
                  <tr>
                    <th className="px-4 py-2.5">Mã phiếu</th>
                    <th className="px-4 py-2.5">Ngày</th>
                    <th className="px-4 py-2.5">Loại</th>
                    <th className="px-4 py-2.5">Ca</th>
                    <th className="px-4 py-2.5">Người lập</th>
                    <th className="px-4 py-2.5 text-center">Trạng thái</th>
                    <th className="px-4 py-2.5 text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2ECE8]">
                  {paginatedTransactions.map((tx) => (
                    <tr
                      key={tx.id}
                      onClick={() => openDetailModal(tx)}
                      className="hover:bg-[#FAF8F6] cursor-pointer"
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#4E342E] whitespace-nowrap">{tx.code}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(tx.txDate)}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{TX_TYPE_LABELS[tx.type] ?? tx.type}</td>
                      <td className="px-4 py-2.5 text-[#795548] whitespace-nowrap">{tx.shiftName || '-'}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{tx.createdByName}</td>
                      <td className="px-4 py-2.5 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            tx.status === 'POSTED'
                              ? 'bg-[#EAF6EE] text-[#1E7E45]'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {tx.status === 'POSTED' ? 'ĐÃ LƯU' : 'ĐÃ HỦY'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetailModal(tx);
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-[#4E342E] hover:underline cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Chi tiết</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {totalTxPages > 1 && (
              <div className="px-5 py-3 border-t border-[#EAE2DC] bg-[#FAF8F6] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#8D6E63]">
                  Hiển thị {startIdx + 1}–{Math.min(startIdx + TX_PAGE_SIZE, recentTransactions.length)} / {recentTransactions.length} phiếu
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-full border border-[#DDD3CC] bg-white text-[#5D4037] font-semibold disabled:opacity-40 hover:bg-[#FAF6F2] cursor-pointer disabled:cursor-default"
                  >
                    Trước
                  </button>
                  {Array.from({ length: totalTxPages }, (_, idx) => idx + 1)
                    .filter((p) => p === 1 || p === totalTxPages || Math.abs(p - safePage) <= 1)
                    .reduce<(number | '...')[]>((acc, p, idx, arr) => {
                      if (idx > 0 && p - arr[idx - 1] > 1) acc.push('...');
                      acc.push(p);
                      return acc;
                    }, [])
                    .map((item, idx) =>
                      item === '...' ? (
                        <span key={`dots-${idx}`} className="px-1.5 text-[#8D6E63]">
                          ...
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setTxPage(item)}
                          className={`w-7 h-7 rounded-full font-semibold cursor-pointer ${
                            safePage === item
                              ? 'bg-[#4E342E] text-white'
                              : 'bg-white border border-[#DDD3CC] text-[#5D4037] hover:bg-[#FAF6F2]'
                          }`}
                        >
                          {item}
                        </button>
                      )
                    )}
                  <button
                    type="button"
                    disabled={safePage >= totalTxPages}
                    onClick={() => setTxPage((p) => Math.min(totalTxPages, p + 1))}
                    className="px-3 py-1.5 rounded-full border border-[#DDD3CC] bg-white text-[#5D4037] font-semibold disabled:opacity-40 hover:bg-[#FAF6F2] cursor-pointer disabled:cursor-default"
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Detail & Delete Popup Modal */}
      {detailTx && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#2D1E1B]">
                  Chi tiết phiếu {detailTx.code}
                </h2>
                <p className="text-xs text-[#8D6E63]">
                  {TX_TYPE_LABELS[detailTx.type] ?? detailTx.type} • Ngày {formatDate(detailTx.txDate)}
                  {detailTx.shiftName ? ` • ${detailTx.shiftName}` : ''} • Lập bởi{' '}
                  {detailTx.createdByName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTx(null)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
              {modalError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                  {modalError}
                </div>
              )}

              {detailTx.note && (
                <div className="p-3 rounded-xl bg-[#FAF6F2] border border-[#E6DDD8] text-xs text-[#4E342E]">
                  <strong>Ghi chú / Nhân viên:</strong> {detailTx.note}
                </div>
              )}

              {detailImageList.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#4E342E]">
                    Hình ảnh đính kèm ({detailImageList.length} ảnh):
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {detailImageList.map((imgSrc, idx) => (
                      <div
                        key={`${imgSrc}-${idx}`}
                        className="rounded-xl border border-[#EAE2DC] overflow-hidden bg-[#FAF8F6] hover:opacity-95"
                      >
                        <SecureImage
                          src={imgSrc}
                          alt={`Ảnh phiếu ${detailTx.code} #${idx + 1}`}
                          className="w-full h-36 object-cover"
                          onClick={() =>
                            setLightbox({
                              images: detailImageList,
                              index: idx,
                              title: `Phiếu ${detailTx.code}`,
                            })
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="border border-[#EAE2DC] rounded-xl overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-[#795548]">
                    <tr>
                      <th className="px-3.5 py-2.5">Mã</th>
                      <th className="px-3.5 py-2.5">Tên nguyên liệu</th>
                      <th className="px-3.5 py-2.5 text-right">Số lượng</th>
                      <th className="px-3.5 py-2.5 text-right">Tồn trước</th>
                      <th className="px-3.5 py-2.5 text-right">Biến động</th>
                      <th className="px-3.5 py-2.5 text-right">Tồn sau</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE8]">
                    {detailTx.items.map((i) => (
                      <tr key={i.id}>
                        <td className="px-3.5 py-2.5 font-mono text-[#795548]">{i.productCode}</td>
                        <td className="px-3.5 py-2.5 font-semibold text-[#2D1E1B]">
                          {i.productName}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          {formatNumber(i.quantity)} {i.unit}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">{formatNumber(i.stockBefore)}</td>
                        <td
                          className={`px-3.5 py-2.5 text-right font-bold ${
                            i.stockDelta >= 0 ? 'text-[#1E7E45]' : 'text-[#C62828]'
                          }`}
                        >
                          {i.stockDelta >= 0
                            ? `+${formatNumber(i.stockDelta)}`
                            : formatNumber(i.stockDelta)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-bold text-[#2D1E1B]">
                          {formatNumber(i.stockAfter)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#EAE2DC] bg-[#FAF8F6] flex flex-wrap items-center justify-between gap-3 rounded-b-2xl">
              {isAdmin ? (
                !confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-red-200 bg-red-50 hover:bg-red-100 text-[#C62828] text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa phiếu (Hoàn tồn kho)</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#C62828]">
                      Xác nhận xóa &amp; hoàn lại tồn kho?
                    </span>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={handleDeleteTransaction}
                      className="px-4 py-1.5 rounded-full bg-[#C62828] hover:bg-red-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                    >
                      {deleting ? 'Đang xóa...' : 'Đồng ý xóa'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-3 py-1.5 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                )
              ) : (
                <span className="text-xs text-[#8D6E63]">
                  Chỉ tài khoản ADMIN mới có quyền xóa/hoàn tồn phiếu.
                </span>
              )}

              <button
                type="button"
                onClick={() => setDetailTx(null)}
                className="px-4 py-2 rounded-full border border-[#DDD3CC] bg-white hover:bg-[#FAF6F2] text-xs font-semibold text-[#4E342E] cursor-pointer"
              >
                Đóng
              </button>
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
