import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Plus, X } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import type { LoanSummaryItem, LoanSummaryResponse, LookupOption, Product } from '../types';
import { formatNumber } from '../utils/format';

export const LoansPage: React.FC = () => {
  const [branches, setBranches] = useState<LookupOption[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<number | null>(null);
  const [summary, setSummary] = useState<LoanSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create Loan Out / Loan Return Modal
  const [showModal, setShowModal] = useState(false);
  const [loanType, setLoanType] = useState<'LOAN_OUT' | 'LOAN_RETURN'>('LOAN_OUT');
  const [modalBranchId, setModalBranchId] = useState<string>('');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [modalProductId, setModalProductId] = useState<string>('');
  const [modalQty, setModalQty] = useState<string>('1');
  const [waiveReturn, setWaiveReturn] = useState(false);
  const [modalNote, setModalNote] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadInitial = useCallback(async () => {
    try {
      const [branchOpts, prodList] = await Promise.all([
        apiRequest<LookupOption[]>('/lookups/branches'),
        apiRequest<Product[]>('/products?activeOnly=true'),
      ]);
      setBranches(branchOpts);
      setProducts(prodList);
      if (branchOpts.length > 0 && selectedBranchId === null) {
        setSelectedBranchId(branchOpts[0].id);
      }
      if (prodList.length > 0 && !modalProductId) {
        setModalProductId(String(prodList[0].id));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải danh sách chi nhánh.');
    }
  }, [selectedBranchId, modalProductId]);

  const loadSummary = useCallback(async (branchId: number | null) => {
    setLoading(true);
    setError(null);
    try {
      const query = branchId ? `?branchId=${branchId}` : '';
      const data = await apiRequest<LoanSummaryResponse>(`/loans/summary${query}`);
      setSummary(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải công nợ mượn – trả.');
    } finally {
      setLoading(false);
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

  const openNewLoanModal = () => {
    setLoanType('LOAN_OUT');
    setModalBranchId(selectedBranchId ? String(selectedBranchId) : branches[0] ? String(branches[0].id) : '');
    setModalProductId(products[0] ? String(products[0].id) : '');
    setModalQty('1');
    setWaiveReturn(false);
    setModalNote('');
    setModalError(null);
    setShowModal(true);
  };

  const openQuickReturnModal = (item: LoanSummaryItem) => {
    setLoanType('LOAN_RETURN');
    setModalBranchId(selectedBranchId ? String(selectedBranchId) : '');
    setModalProductId(String(item.productId));
    setModalQty(String(item.remainingDebt));
    setWaiveReturn(false);
    setModalNote('');
    setModalError(null);
    setShowModal(true);
  };

  const handleSubmitLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);
    try {
      await apiRequest('/loans', {
        method: 'POST',
        body: JSON.stringify({
          type: loanType,
          txDate,
          branchId: Number(modalBranchId),
          note: modalNote.trim() || null,
          items: [
            {
              productId: Number(modalProductId),
              quantity: Number(modalQty),
              waiveReturn: loanType === 'LOAN_RETURN' ? waiveReturn : false,
            },
          ],
        }),
      });
      setShowModal(false);
      setSuccessMsg(
        loanType === 'LOAN_OUT'
          ? 'Đã tạo phiếu cho chi nhánh mượn thành công.'
          : waiveReturn
          ? 'Đã xác nhận không cần trả và tất toán công nợ.'
          : 'Đã ghi nhận chi nhánh trả hàng và cộng lại tồn kho.'
      );
      await loadSummary(selectedBranchId);
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'Không thể lưu phiếu mượn/trả.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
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
        <span>
          Chi nhánh <strong>{summary?.selectedBranchName || '...'}</strong> hiện đang nợ kho tổng:{' '}
          <strong>{summary?.totalDebtItemsCount ?? 0} mặt hàng</strong>
        </span>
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

      {/* Loan Out / Return Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-lg">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2D1E1B]">
                {loanType === 'LOAN_OUT' ? 'Cho chi nhánh mượn hàng' : 'Ghi nhận chi nhánh trả hàng'}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitLoan} className="p-6 space-y-4">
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
                  Cho mượn (LOAN_OUT)
                </button>
                <button
                  type="button"
                  onClick={() => setLoanType('LOAN_RETURN')}
                  className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                    loanType === 'LOAN_RETURN' ? 'bg-[#4E342E] text-white' : 'text-[#5D4037]'
                  }`}
                >
                  Trả hàng (LOAN_RETURN)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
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
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">Nguyên liệu *</label>
                <select
                  required
                  value={modalProductId}
                  onChange={(e) => setModalProductId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm bg-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.code}] {p.name} (Tồn: {formatNumber(p.currentStock)} {p.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">Số lượng *</label>
                <input
                  type="number"
                  required
                  min="0.001"
                  step="any"
                  value={modalQty}
                  onChange={(e) => setModalQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                />
              </div>

              {loanType === 'LOAN_RETURN' && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FAF6F2] border border-[#E6DDD8] text-xs text-[#4E342E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waiveReturn}
                    onChange={(e) => setWaiveReturn(e.target.checked)}
                    className="rounded accent-[#4E342E]"
                  />
                  <span>
                    <strong>Không cần trả</strong> (tất toán nợ cho chi nhánh, không cộng lại vào tồn kho)
                  </span>
                </label>
              )}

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
                  disabled={submitting}
                  className="px-5 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Đang lưu...' : 'Xác nhận lưu phiếu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
