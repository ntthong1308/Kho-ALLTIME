import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, CheckCircle2, Eye, ImagePlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { VietnameseDateInput } from '../components/VietnameseDateInputs';
import { ImageLightbox } from '../components/ImageLightbox';
import { SecureImage } from '../components/SecureImage';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { LoanSummaryItem, LoanSummaryResponse, LookupOption, Product, StockTransaction } from '../types';
import { formatDate, formatNumber, resolveMediaUrl, TX_TYPE_LABELS } from '../utils/format';
import { compressImageFile } from '../utils/imageCompress';

interface LoanDraftLine {
  product: Product;
  quantity: string;
}

const normalizeText = (value?: string | null) =>
  (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

const isDefaultBranchName = (name?: string | null) => normalizeText(name).includes('ut tich');

export const LoansPage: React.FC = () => {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [branches, setBranches] = useState<LookupOption[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [staffList, setStaffList] = useState<LookupOption[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<number | null>(null);
  const [summary, setSummary] = useState<LoanSummaryResponse | null>(null);
  const [recentLoans, setRecentLoans] = useState<StockTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Detail / Edit / Delete Loan Modals
  const [detailTx, setDetailTx] = useState<StockTransaction | null>(null);
  const [lightbox, setLightbox] = useState<{
    images: string[];
    index: number;
    title?: string;
  } | null>(null);
  const [editingTx, setEditingTx] = useState<StockTransaction | null>(null);
  const [editQtyMap, setEditQtyMap] = useState<Record<number, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingTx, setDeletingTx] = useState<StockTransaction | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Create Loan Out / Loan Return Modal
  const [showModal, setShowModal] = useState(false);
  const [loanType, setLoanType] = useState<'LOAN_OUT' | 'LOAN_RETURN'>('LOAN_OUT');
  const [modalBranchId, setModalBranchId] = useState<string>('');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [modalStaffName, setModalStaffName] = useState('');
  const [modalLines, setModalLines] = useState<LoanDraftLine[]>([]);
  const [productQuery, setProductQuery] = useState<string>('');
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const productDropdownRef = useRef<HTMLDivElement | null>(null);
  const [waiveReturn, setWaiveReturn] = useState(false);
  const [modalNote, setModalNote] = useState('');
  const [modalImageUrls, setModalImageUrls] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadInitial = useCallback(async () => {
    try {
      const [branchOpts, prodList, staffOpts] = await Promise.all([
        apiRequest<LookupOption[]>('/lookups/branches'),
        apiRequest<Product[]>('/products?activeOnly=true'),
        apiRequest<LookupOption[]>('/lookups/staff'),
      ]);
      setBranches(branchOpts);
      setProducts(prodList);
      setStaffList(staffOpts);
      if (branchOpts.length > 0 && selectedBranchId === null) {
        setSelectedBranchId(branchOpts[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải danh sách chi nhánh.');
    }
  }, [selectedBranchId]);

  const loadSummary = useCallback(async (branchId: number | null, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const query = branchId ? `?branchId=${branchId}` : '';
      const recentQuery = branchId ? `?branchId=${branchId}&limit=20` : '?limit=20';
      const [data, recent] = await Promise.all([
        apiRequest<LoanSummaryResponse>(`/loans/summary${query}`),
        apiRequest<StockTransaction[]>(`/loans/recent${recentQuery}`),
      ]);
      setSummary(data);
      setRecentLoans(recent);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải công nợ mượn – trả.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (selectedBranchId !== null) {
      loadSummary(selectedBranchId);
    }
  }, [selectedBranchId, loadSummary]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (productDropdownRef.current && !productDropdownRef.current.contains(event.target as Node)) {
        setShowProductDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredProducts = useMemo(() => {
    const selectedIds = new Set(modalLines.map((l) => l.product.id));
    const q = normalizeText(productQuery);
    return products
      .filter((p) => !selectedIds.has(p.id))
      .filter((p) => !q || normalizeText(p.code).includes(q) || normalizeText(p.name).includes(q));
  }, [products, productQuery, modalLines]);

  const addModalLine = (product: Product) => {
    setModalLines((prev) => [...prev, { product, quantity: '1' }]);
    setProductQuery('');
    setShowProductDropdown(false);
    setModalError(null);
  };

  const updateModalLineQty = (productId: number, value: string) => {
    setModalLines((prev) =>
      prev.map((l) => (l.product.id === productId ? { ...l, quantity: value } : l))
    );
  };

  const removeModalLine = (productId: number) => {
    setModalLines((prev) => prev.filter((l) => l.product.id !== productId));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setModalError(null);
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
      setModalImageUrls((prev) => [...prev, ...uploadedUrls]);
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'Không thể tải lên hình ảnh.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const removeUploadedImage = (idxToRemove: number) => {
    setModalImageUrls((prev) => prev.filter((_, idx) => idx !== idxToRemove));
  };

  const modalBranchName = useMemo(
    () => branches.find((b) => String(b.id) === modalBranchId)?.name ?? '',
    [branches, modalBranchId]
  );
  const modalBranchIsDefault = isDefaultBranchName(modalBranchName);

  const openNewLoanModal = () => {
    setLoanType('LOAN_OUT');
    setModalBranchId(selectedBranchId ? String(selectedBranchId) : branches[0] ? String(branches[0].id) : '');
    setModalStaffName('');
    setModalLines([]);
    setProductQuery('');
    setShowProductDropdown(false);
    setWaiveReturn(false);
    setModalNote('');
    setModalImageUrls([]);
    setModalError(null);
    setShowModal(true);
  };

  const openQuickReturnModal = (item: LoanSummaryItem) => {
    setLoanType('LOAN_RETURN');
    setModalBranchId(selectedBranchId ? String(selectedBranchId) : '');
    setModalStaffName('');
    const matchedProd = products.find((p) => p.id === item.productId);
    setModalLines(
      matchedProd
        ? [{ product: matchedProd, quantity: String(item.remainingDebt) }]
        : []
    );
    setProductQuery('');
    setShowProductDropdown(false);
    setWaiveReturn(false);
    setModalNote('');
    setModalImageUrls([]);
    setModalError(null);
    setShowModal(true);
  };

  const openEditLoanModal = (tx: StockTransaction) => {
    if (!isAdmin) return;
    const map: Record<number, string> = {};
    for (const item of tx.items) {
      map[item.id] = String(item.quantity);
    }
    setEditQtyMap(map);
    setEditingTx(tx);
  };

  const handleSaveEditLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx || !isAdmin) return;
    setSavingEdit(true);
    setError(null);
    try {
      for (const item of editingTx.items) {
        const nextQty = Number(editQtyMap[item.id]);
        if (!nextQty || nextQty <= 0) {
          throw new Error(`Số lượng cho [${item.productCode}] phải lớn hơn 0.`);
        }
        if (nextQty !== item.quantity) {
          await apiRequest<StockTransaction>(`/loans/${editingTx.id}/items/${item.id}`, {
            method: 'PUT',
            body: JSON.stringify({ quantity: nextQty }),
          });
        }
      }
      const code = editingTx.code;
      setEditingTx(null);
      showSuccess(`Đã cập nhật số lượng phiếu ${code} và đồng bộ tồn kho!`);
      await loadSummary(selectedBranchId, true);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Không thể cập nhật phiếu mượn/trả.';
      setError(msg);
      showError(msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDeleteLoan = async () => {
    if (!deletingTx || !isAdmin) return;
    setDeleting(true);
    setError(null);
    try {
      await apiRequest<void>(`/loans/${deletingTx.id}`, { method: 'DELETE' });
      const code = deletingTx.code;
      setDeletingTx(null);
      showSuccess(`Đã xóa phiếu ${code} và hoàn lại tồn kho tổng!`);
      await loadSummary(selectedBranchId, true);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể xóa phiếu mượn/trả.';
      setError(msg);
      showError(msg);
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmitLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (modalLines.length === 0) {
      setModalError('Vui lòng chọn ít nhất 1 nguyên liệu.');
      return;
    }
    if (modalLines.some((l) => !Number(l.quantity) || Number(l.quantity) <= 0)) {
      setModalError('Số lượng của tất cả nguyên liệu phải lớn hơn 0.');
      return;
    }
    if (modalImageUrls.length === 0) {
      setModalError('Vui lòng đính kèm ít nhất 1 hình ảnh minh chứng trước khi tạo phiếu.');
      return;
    }
    setModalError(null);
    setSubmitting(true);
    try {
      await apiRequest('/loans', {
        method: 'POST',
        body: JSON.stringify({
          type: loanType,
          txDate,
          branchId: Number(modalBranchId),
          staffName: modalStaffName.trim() || null,
          note: modalNote.trim() || null,
          imageUrls: modalImageUrls,
          items: modalLines.map((l) => ({
            productId: l.product.id,
            quantity: Number(l.quantity),
            waiveReturn: loanType === 'LOAN_RETURN' ? waiveReturn : false,
          })),
        }),
      });
      setShowModal(false);
      if (modalBranchIsDefault) {
        setSuccessMsg(
          loanType === 'LOAN_OUT'
            ? 'Đã ghi nhận Út Tịch mượn hàng và cộng vào kho tổng.'
            : waiveReturn
            ? 'Đã xác nhận không cần trả và tất toán công nợ.'
            : 'Đã ghi nhận Út Tịch trả hàng và trừ tồn kho tổng.'
        );
      } else {
        setSuccessMsg(
          loanType === 'LOAN_OUT'
            ? 'Đã tạo phiếu cho chi nhánh mượn và trừ tồn kho tổng.'
            : waiveReturn
            ? 'Đã xác nhận không cần trả và tất toán công nợ.'
            : 'Đã ghi nhận chi nhánh trả hàng và cộng lại tồn kho tổng.'
        );
      }
      await loadSummary(selectedBranchId, true);
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'Không thể lưu phiếu mượn/trả.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 lg:h-full lg:overflow-y-auto lg:pr-1">
      {/* Top Bar: Branch Tabs + Create Button (Hình 6) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-[#EAE2DC]">
          {branches.map((b) => (
            <button
              key={b.id}
              onClick={() => {
                setSelectedBranchId(b.id);
                setSuccessMsg(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                selectedBranchId === b.id
                  ? 'bg-[#4E342E] text-white shadow-sm'
                  : 'text-[#5D4037] hover:bg-[#FAF6F2]'
              }`}
            >
              Chi nhánh {b.name}
            </button>
          ))}
        </div>

        <button
          onClick={openNewLoanModal}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold shadow-sm cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tạo phiếu mượn / trả</span>
        </button>
      </div>

      {/* Info Banner (Hình 6) */}
      <div className="bg-[#F3ECE6] border border-[#E6DDD8] rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm text-[#4E342E]">
        <Calendar className="w-4 h-4 text-[#6D4C41]" />
        {isDefaultBranchName(summary?.selectedBranchName) ? (
          <span>
            Chi nhánh <strong>{summary?.selectedBranchName || '...'}</strong> (Kho tổng) hiện đang mượn:{' '}
            <strong>{summary?.totalDebtItemsCount ?? 0} mặt hàng</strong>
          </span>
        ) : (
          <span>
            Chi nhánh <strong>{summary?.selectedBranchName || '...'}</strong> hiện đang nợ kho tổng:{' '}
            <strong>{summary?.totalDebtItemsCount ?? 0} mặt hàng</strong>
          </span>
        )}
      </div>

      {successMsg && (
        <div className="px-4 py-3 rounded-xl bg-[#EAF6EE] border border-emerald-200 text-[#1E7E45] text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{successMsg}</span>
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Debt Table (Hình 6) */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-xs text-[#795548]">
              <tr>
                <th className="px-4 py-3 font-semibold">Tên nguyên liệu</th>
                {branches.map((b) => (
                  <th key={b.id} className="px-4 py-3 font-semibold text-right">
                    {b.name} mượn
                  </th>
                ))}
                <th className="px-4 py-3 font-semibold text-right">Đã trả lại</th>
                <th className="px-4 py-3 font-semibold text-right">Còn nợ thực tế</th>
                <th className="px-4 py-3 font-semibold">Ghi chú lịch sử</th>
                <th className="px-4 py-3 font-semibold text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2ECE8]">
              {loading ? (
                <tr>
                  <td colSpan={branches.length + 5} className="px-4 py-10 text-center text-[#8D6E63]">
                    Đang tải sổ mượn – trả...
                  </td>
                </tr>
              ) : !summary || summary.items.length === 0 ? (
                <tr>
                  <td colSpan={branches.length + 5} className="px-4 py-10 text-center text-[#8D6E63]">
                    Chưa có giao dịch mượn – trả nào cho chi nhánh này.
                  </td>
                </tr>
              ) : (
                summary.items.map((item) => {
                  const isWaivedSettled = item.remainingDebt === 0 && item.selectedBranchWaived > 0;
                  return (
                    <tr key={item.productId} className="hover:bg-[#FAF8F6]">
                      <td className="px-4 py-3.5 font-semibold text-[#2D1E1B]">
                        {item.productName}
                      </td>
                      {branches.map((b) => (
                        <td key={b.id} className="px-4 py-3.5 text-right tabular-nums text-[#5D4037]">
                          {formatNumber(item.borrowedByBranch[String(b.id)] ?? 0)}
                        </td>
                      ))}
                      <td className="px-4 py-3.5 text-right tabular-nums text-[#5D4037]">
                        {formatNumber(item.selectedBranchReturned)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-bold text-[#2D1E1B]">
                        {formatNumber(item.remainingDebt)} {item.unit}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#795548]">
                        {isWaivedSettled ? (
                          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#EFE8E3] text-[#5D4037] font-semibold">
                            Không cần trả
                          </span>
                        ) : (
                          item.historyNote
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        {item.remainingDebt > 0 ? (
                          <button
                            onClick={() => openQuickReturnModal(item)}
                            className="px-3.5 py-1.5 rounded-full border border-[#DDD3CC] bg-white hover:bg-[#FAF6F2] text-xs font-semibold text-[#4E342E] cursor-pointer"
                          >
                            Ghi nhận trả
                          </button>
                        ) : (
                          <span className="text-xs text-[#8D6E63]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Loan Transactions Table */}
      <div className="bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EAE2DC] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#2D1E1B]">
            Phiếu mượn – trả gần đây ({summary?.selectedBranchName || '...'})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left min-w-[760px]">
            <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-[#795548] whitespace-nowrap">
              <tr>
                <th className="px-4 py-2.5">Mã phiếu</th>
                <th className="px-4 py-2.5">Ngày</th>
                <th className="px-4 py-2.5">Loại</th>
                <th className="px-4 py-2.5">Chi nhánh</th>
                <th className="px-4 py-2.5">Người lập</th>
                <th className="px-4 py-2.5 text-center">Trạng thái</th>
                <th className="px-4 py-2.5 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2ECE8]">
              {recentLoans.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#8D6E63]">
                    Chưa có phiếu mượn – trả nào cho chi nhánh này.
                  </td>
                </tr>
              ) : (
                recentLoans.map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() => setDetailTx(tx)}
                    className="hover:bg-[#FAF8F6] cursor-pointer"
                  >
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#4E342E] whitespace-nowrap">
                      {tx.code}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(tx.txDate)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {TX_TYPE_LABELS[tx.type] ?? tx.type}
                    </td>
                    <td className="px-4 py-2.5 text-[#795548] whitespace-nowrap">
                      {tx.branchName || summary?.selectedBranchName || '-'}
                    </td>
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
                      <div className="inline-flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailTx(tx);
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-[#4E342E] hover:underline cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Chi tiết</span>
                        </button>
                        {isAdmin && tx.status === 'POSTED' && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditLoanModal(tx);
                              }}
                              title="Sửa số lượng"
                              className="p-1 rounded-lg hover:bg-[#FAF6F2] text-[#4E342E] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeletingTx(tx);
                              }}
                              title="Xóa phiếu"
                              className="p-1 rounded-lg hover:bg-red-50 text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Loan Out / Return Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-xl max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between shrink-0">
              <h2 className="text-base font-bold text-[#2D1E1B]">
                {modalBranchIsDefault
                  ? loanType === 'LOAN_OUT'
                    ? 'Út Tịch (Kho tổng) mượn hàng'
                    : 'Út Tịch (Kho tổng) trả hàng'
                  : loanType === 'LOAN_OUT'
                  ? 'Cho chi nhánh mượn hàng'
                  : 'Ghi nhận chi nhánh trả hàng'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitLoan} className="p-6 space-y-4 overflow-y-auto flex-1">
              {modalError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                  {modalError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 bg-[#FAF6F2] p-1 rounded-xl border border-[#E6DDD8]">
                <button
                  type="button"
                  onClick={() => {
                    setLoanType('LOAN_OUT');
                    setWaiveReturn(false);
                  }}
                  className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                    loanType === 'LOAN_OUT' ? 'bg-[#4E342E] text-white' : 'text-[#5D4037]'
                  }`}
                >
                  Mượn hàng
                </button>
                <button
                  type="button"
                  onClick={() => setLoanType('LOAN_RETURN')}
                  className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                    loanType === 'LOAN_RETURN' ? 'bg-[#4E342E] text-white' : 'text-[#5D4037]'
                  }`}
                >
                  Trả hàng
                </button>
              </div>

              <div className="px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#EAE2DC] text-[11px] text-[#5D4037]">
                {modalBranchIsDefault
                  ? loanType === 'LOAN_OUT'
                    ? 'Kho tổng (Út Tịch) mượn hàng từ Ba Vân → Cộng hàng vào kho tổng.'
                    : 'Kho tổng (Út Tịch) trả hàng lại Ba Vân → Trừ hàng ở kho tổng.'
                  : loanType === 'LOAN_OUT'
                  ? `Chi nhánh ${modalBranchName || 'này'} mượn hàng từ kho tổng → Trừ hàng ở kho tổng.`
                  : `Chi nhánh ${modalBranchName || 'này'} trả hàng cho kho tổng → Cộng hàng vào kho tổng.`}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">Chi nhánh *</label>
                  <select
                    required
                    value={modalBranchId}
                    onChange={(e) => setModalBranchId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm bg-white"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">Ngày phiếu *</label>
                  <VietnameseDateInput
                    required
                    value={txDate}
                    onChange={setTxDate}
                    className="w-full rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">
                    {loanType === 'LOAN_OUT' ? 'Nhân viên cho mượn' : 'Nhân viên nhận / trả'}
                  </label>
                  <input
                    type="text"
                    list="loan-staff-suggestions"
                    value={modalStaffName}
                    onChange={(e) => setModalStaffName(e.target.value)}
                    placeholder="Nhập tên nhân viên..."
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm bg-white"
                  />
                  <datalist id="loan-staff-suggestions">
                    {staffList.map((u) => (
                      <option key={u.id} value={u.name} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div ref={productDropdownRef} className="relative">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-[#4E342E]">
                    Nguyên liệu * ({modalLines.length} mặt hàng)
                  </label>
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#8D6E63] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={productQuery}
                    onFocus={() => setShowProductDropdown(true)}
                    onChange={(e) => {
                      setProductQuery(e.target.value);
                      setShowProductDropdown(true);
                    }}
                    placeholder="Gõ tên hoặc mã nguyên liệu để thêm nhiều mặt hàng..."
                    className="w-full pl-9 pr-8 py-2 rounded-xl border border-[#DDD3CC] text-sm bg-white focus:outline-none focus:border-[#4E342E]"
                  />
                  {productQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setProductQuery('');
                        setShowProductDropdown(true);
                      }}
                      title="Xóa từ khóa tìm kiếm"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[#8D6E63] hover:text-[#4E342E] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {showProductDropdown && (
                  <div className="absolute z-30 mt-1 w-full bg-white rounded-xl border border-[#EAE2DC] shadow-lg max-h-52 overflow-y-auto divide-y divide-[#F2ECE8]">
                    {filteredProducts.length === 0 ? (
                      <div className="px-3.5 py-2.5 text-xs text-[#8D6E63]">
                        Không còn nguyên liệu phù hợp.
                      </div>
                    ) : (
                      filteredProducts.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => addModalLine(p)}
                          className="w-full px-3.5 py-2 text-left hover:bg-[#FAF6F2] flex items-center justify-between gap-2 text-sm cursor-pointer"
                        >
                          <div className="truncate">
                            <span className="font-mono text-xs font-bold text-[#4E342E] mr-2">
                              {p.code}
                            </span>
                            <span className="font-medium text-[#2D1E1B]">{p.name}</span>
                          </div>
                          <span className="text-xs text-[#795548] shrink-0">
                            Tồn: {formatNumber(p.currentStock)} {p.unit}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {modalLines.length > 0 && (
                <div className="border border-[#EAE2DC] rounded-xl divide-y divide-[#F2ECE8] bg-[#FAF8F6]">
                  {modalLines.map((line) => (
                    <div
                      key={line.product.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-[#2D1E1B] truncate">
                          [{line.product.code}] {line.product.name}
                        </div>
                        <div className="text-[11px] text-[#8D6E63]">
                          Tồn hiện tại: {formatNumber(line.product.currentStock)} {line.product.unit}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="number"
                          required
                          min="0.001"
                          step="any"
                          value={line.quantity}
                          onChange={(e) => updateModalLineQty(line.product.id, e.target.value)}
                          className="w-20 px-2.5 py-1.5 rounded-lg border border-[#DDD3CC] text-right font-bold text-sm bg-white"
                        />
                        <span className="text-xs text-[#795548] w-10 truncate">
                          {line.product.unit}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeModalLine(line.product.id)}
                          title="Xóa nguyên liệu này"
                          className="p-1.5 rounded-lg text-[#8D6E63] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {loanType === 'LOAN_RETURN' && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FAF6F2] border border-[#E6DDD8] text-xs text-[#4E342E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waiveReturn}
                    onChange={(e) => setWaiveReturn(e.target.checked)}
                    className="rounded accent-[#4E342E]"
                  />
                  <span>
                    <strong>Không cần trả</strong> (tất toán nợ, không làm thay đổi tồn kho tổng)
                  </span>
                </label>
              )}

              {/* Required Image Upload */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#4E342E]">
                    Hình ảnh minh chứng * ({modalImageUrls.length} ảnh)
                  </label>
                  {modalImageUrls.length > 0 && (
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

                {modalImageUrls.length === 0 ? (
                  <label className="flex flex-col items-center justify-center gap-1 px-4 py-3.5 rounded-xl border-2 border-dashed border-[#D7CCC8] bg-[#FAF8F6] hover:bg-[#F5EFEA] cursor-pointer transition-colors text-center">
                    <ImagePlus className="w-5 h-5 text-[#6D4C41]" />
                    <span className="text-xs font-semibold text-[#4E342E]">
                      {uploadingImage ? 'Đang tải ảnh lên...' : 'Chọn hình ảnh minh chứng'}
                    </span>
                    <span className="text-[11px] text-[#8D6E63]">
                      Bắt buộc có ít nhất 1 hình mới được tạo phiếu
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
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {modalImageUrls.map((url, idx) => {
                      const resolved = resolveMediaUrl(url);
                      if (!resolved) return null;
                      return (
                        <div
                          key={`${url}-${idx}`}
                          className="relative rounded-xl border border-[#DDD3CC] overflow-hidden bg-[#FAF8F6]"
                        >
                          <SecureImage
                            src={resolved}
                            alt={`Ảnh ${idx + 1}`}
                            className="w-full h-20 object-cover"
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
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">Ghi chú</label>
                <input
                  type="text"
                  value={modalNote}
                  onChange={(e) => setModalNote(e.target.value)}
                  placeholder="Ví dụ: Chi nhánh Ba Vân mượn bổ sung cuối tuần"
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploadingImage}
                  className="px-5 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Đang lưu...' : 'Xác nhận lưu phiếu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Edit Loan Quantities Modal (ADMIN only) */}
      {isAdmin && editingTx && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-lg">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2D1E1B]">
                Sửa số lượng phiếu {editingTx.code}
              </h2>
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditLoan} className="p-6 space-y-4">
              <div className="border border-[#EAE2DC] rounded-xl divide-y divide-[#F2ECE8]">
                {editingTx.items.map((item) => (
                  <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#2D1E1B] truncate">
                        [{item.productCode}] {item.productName}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        required
                        min="0.001"
                        step="any"
                        value={editQtyMap[item.id] ?? ''}
                        onChange={(e) =>
                          setEditQtyMap((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="w-24 px-2.5 py-1.5 rounded-lg border border-[#DDD3CC] text-right font-bold text-sm"
                      />
                      <span className="text-xs text-[#795548] w-10 truncate">{item.unit}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTx(null)}
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Loan Confirmation Modal (ADMIN only) */}
      {isAdmin && deletingTx && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-base font-bold text-[#2D1E1B]">Xác nhận xóa phiếu mượn – trả</h2>
            <p className="text-sm text-[#4E342E]">
              Bạn có chắc muốn xóa phiếu <strong>{deletingTx.code}</strong>? Hệ thống sẽ tự động hoàn lại tồn kho tổng và cập nhật lại công nợ chi nhánh.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingTx(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteLoan}
                disabled={deleting}
                className="px-5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Detail Popup Modal (giống Tạo Phiếu) */}
      {detailTx && (() => {
        const detailImages = (
          detailTx.imageUrls && detailTx.imageUrls.length > 0
            ? detailTx.imageUrls
            : detailTx.imageUrl
            ? [detailTx.imageUrl]
            : []
        )
          .map(resolveMediaUrl)
          .filter((u): u is string => Boolean(u));
        return (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col">
              <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#2D1E1B]">
                    Chi tiết phiếu {detailTx.code}
                  </h2>
                  <p className="text-xs text-[#8D6E63]">
                    {TX_TYPE_LABELS[detailTx.type] ?? detailTx.type} • Ngày {formatDate(detailTx.txDate)}
                    {detailTx.branchName ? ` • ${detailTx.branchName}` : ''} • Lập bởi{' '}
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
                {detailTx.note && (
                  <div className="p-3 rounded-xl bg-[#FAF6F2] border border-[#E6DDD8] text-xs text-[#4E342E]">
                    <strong>Ghi chú / Nhân viên:</strong> {detailTx.note}
                  </div>
                )}

                {detailImages.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#4E342E]">
                      Hình ảnh đính kèm ({detailImages.length} ảnh):
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {detailImages.map((imgSrc, idx) => (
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
                                images: detailImages,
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
                {isAdmin && detailTx.status === 'POSTED' ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailTx;
                        setDetailTx(null);
                        openEditLoanModal(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#DDD3CC] bg-white hover:bg-[#FAF6F2] text-[#4E342E] text-xs font-semibold cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Sửa số lượng</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailTx;
                        setDetailTx(null);
                        setDeletingTx(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa phiếu</span>
                    </button>
                  </div>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => setDetailTx(null)}
                  className="px-5 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        );
      })()}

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
