import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Pencil, Plus, Trash2, X } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { BranchItem, ShiftItem, UserRole, UserSummary } from '../types';

export const AdminPage: React.FC = () => {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [users, setUsers] = useState<UserSummary[]>([]);
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // User Modal
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserSummary | null>(null);
  const [uFullName, setUFullName] = useState('');
  const [uUsername, setUUsername] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState<UserRole>('STAFF');
  const [uActive, setUActive] = useState(true);
  const [savingUser, setSavingUser] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState<number | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserSummary | null>(null);
  const [deletingUserBusy, setDeletingUserBusy] = useState(false);

  // Shift Modal
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [editingShift, setEditingShift] = useState<ShiftItem | null>(null);
  const [shiftName, setShiftName] = useState('');
  const [shiftActive, setShiftActive] = useState(true);

  // Branch Modal
  const [showBranchModal, setShowBranchModal] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchItem | null>(null);
  const [branchName, setBranchName] = useState('');
  const [branchNote, setBranchNote] = useState('');
  const [branchActive, setBranchActive] = useState(true);

  const loadAdminData = useCallback(async (silent = false) => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [uList, sList, bList] = await Promise.all([
        apiRequest<UserSummary[]>('/admin/users'),
        apiRequest<ShiftItem[]>('/admin/shifts'),
        apiRequest<BranchItem[]>('/admin/branches'),
      ]);
      setUsers(uList);
      setShifts(sList);
      setBranches(bList);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể tải dữ liệu quản trị.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  if (!isAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-[#EAE2DC] p-10 text-center max-w-lg mx-auto mt-10">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-3">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-[#2D1E1B]">Khu vực dành riêng cho Chủ quán (ADMIN)</h2>
        <p className="text-xs text-[#8D6E63] mt-1">
          Tài khoản STAFF không có quyền xem hoặc chỉnh sửa phân quyền nhân viên, ca làm việc và chi nhánh.
        </p>
      </div>
    );
  }

  const openCreateUser = () => {
    setEditingUser(null);
    setUFullName('');
    setUUsername('');
    setUPassword('');
    setURole('STAFF');
    setUActive(true);
    setShowUserModal(true);
  };

  const openEditUser = (u: UserSummary) => {
    setEditingUser(u);
    setUFullName(u.fullName);
    setUUsername(u.username);
    setUPassword('');
    setURole(u.role);
    setUActive(u.isActive);
    setShowUserModal(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUser(true);
    setError(null);
    try {
      if (editingUser) {
        await apiRequest(`/admin/users/${editingUser.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            fullName: uFullName.trim(),
            role: uRole,
            isActive: uActive,
            newPassword: uPassword.trim() || null,
          }),
        });
      } else {
        await apiRequest('/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            fullName: uFullName.trim(),
            username: uUsername.trim(),
            password: uPassword,
            role: uRole,
          }),
        });
      }
      setShowUserModal(false);
      showSuccess(editingUser ? 'Đã cập nhật thông tin tài khoản.' : 'Đã tạo tài khoản nhân viên mới.');
      await loadAdminData(true);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể lưu tài khoản.';
      setError(msg);
      showError(msg);
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleUserActive = async (target: UserSummary) => {
    setTogglingUserId(target.id);
    setError(null);
    try {
      const updated = await apiRequest<UserSummary>(`/admin/users/${target.id}/toggle-active`, {
        method: 'PATCH',
      });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
      showSuccess(
        updated.isActive
          ? `Đã bật hoạt động tài khoản @${updated.username}`
          : `Đã tắt hoạt động tài khoản @${updated.username}`
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể đổi trạng thái tài khoản.';
      setError(msg);
      showError(msg);
    } finally {
      setTogglingUserId(null);
    }
  };

  const handleDeleteUser = async () => {
    if (!deletingUser) return;
    setDeletingUserBusy(true);
    setError(null);
    try {
      await apiRequest(`/admin/users/${deletingUser.id}`, { method: 'DELETE' });
      setUsers((prev) => prev.filter((u) => u.id !== deletingUser.id));
      showSuccess(`Đã xóa tài khoản @${deletingUser.username}`);
      setDeletingUser(null);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể xóa tài khoản.';
      setError(msg);
      showError(msg);
      setDeletingUser(null);
    } finally {
      setDeletingUserBusy(false);
    }
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (editingShift) {
        await apiRequest(`/admin/shifts/${editingShift.id}`, {
          method: 'PUT',
          body: JSON.stringify({ name: shiftName.trim(), isActive: shiftActive }),
        });
      } else {
        await apiRequest('/admin/shifts', {
          method: 'POST',
          body: JSON.stringify({ name: shiftName.trim(), isActive: true }),
        });
      }
      setShowShiftModal(false);
      await loadAdminData(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể lưu ca làm việc.');
    }
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (editingBranch) {
        await apiRequest(`/admin/branches/${editingBranch.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: branchName.trim(),
            note: branchNote.trim() || null,
            isActive: branchActive,
          }),
        });
      } else {
        await apiRequest('/admin/branches', {
          method: 'POST',
          body: JSON.stringify({
            name: branchName.trim(),
            note: branchNote.trim() || null,
            isActive: true,
          }),
        });
      }
      setShowBranchModal(false);
      await loadAdminData(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể lưu chi nhánh.');
    }
  };

  return (
    <div className="space-y-4 lg:h-full lg:overflow-y-auto lg:pr-1">
      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* 2-Column Layout (Hình 10) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Danh sách tài khoản & Phân quyền */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#EAE2DC] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EAE2DC] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#2D1E1B]">
                Danh sách tài khoản &amp; Phân quyền
              </h2>
              <p className="text-xs text-[#8D6E63]">
                Quản lý quyền tạo phiếu, chỉnh sửa số liệu và xem báo cáo
              </p>
            </div>
            <button
              onClick={openCreateUser}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#4E342E] hover:bg-[#3E2723] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm nhân viên</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FAF6F2] border-b border-[#EAE2DC] text-xs text-[#795548]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Họ tên</th>
                  <th className="px-4 py-3 font-semibold">Vai trò</th>
                  <th className="px-4 py-3 font-semibold">Quyền hạn tóm tắt</th>
                  <th className="px-4 py-3 font-semibold text-center">Trạng thái</th>
                  <th className="px-4 py-3 font-semibold text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2ECE8]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#8D6E63]">
                      Đang tải danh sách tài khoản...
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const isSelf = user?.id === u.id;
                    const isToggling = togglingUserId === u.id;
                    return (
                      <tr key={u.id} className="hover:bg-[#FAF8F6]">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-[#2D1E1B]">{u.fullName}</div>
                          <div className="text-[11px] text-[#8D6E63]">@{u.username}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-block px-3 py-1 rounded-full text-[11px] font-bold ${
                              u.role === 'ADMIN'
                                ? 'bg-[#4E342E] text-white'
                                : 'bg-[#F3ECE6] text-[#5D4037]'
                            }`}
                          >
                            {u.role === 'ADMIN' ? 'Chủ quán - ADMIN' : 'Nhân viên - STAFF'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#5D4037]">
                          {u.role === 'ADMIN'
                            ? 'Toàn quyền sửa phiếu & danh mục'
                            : 'Chỉ tạo phiếu & xem tồn'}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <div className="inline-flex items-center justify-center gap-2">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={u.isActive}
                              disabled={isSelf || isToggling}
                              title={
                                isSelf
                                  ? 'Không thể tắt tài khoản đang đăng nhập'
                                  : u.isActive
                                  ? 'Bấm để tắt hoạt động'
                                  : 'Bấm để bật hoạt động'
                              }
                              onClick={() => handleToggleUserActive(u)}
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                                u.isActive ? 'bg-[#1E7E45]' : 'bg-gray-300'
                              } ${isSelf || isToggling ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                  u.isActive ? 'translate-x-4.5' : 'translate-x-1'
                                }`}
                              />
                            </button>
                            <span
                              className={`text-[11px] font-bold whitespace-nowrap ${
                                u.isActive ? 'text-[#1E7E45]' : 'text-gray-500'
                              }`}
                            >
                              {u.isActive ? 'Hoạt động' : 'Không hoạt động'}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              type="button"
                              title="Sửa tài khoản"
                              onClick={() => openEditUser(u)}
                              className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#4E342E] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              title={isSelf ? 'Không thể xóa tài khoản đang đăng nhập' : 'Xóa tài khoản'}
                              onClick={() => setDeletingUser(u)}
                              className={`p-1.5 rounded-lg ${
                                isSelf
                                  ? 'text-gray-300 cursor-not-allowed'
                                  : 'hover:bg-red-50 text-[#8D6E63] hover:text-[#C62828] cursor-pointer'
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Cấu hình Ca làm việc & Chi nhánh */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-[#EAE2DC] p-5 space-y-6 h-fit">
          <div>
            <h2 className="text-base font-bold text-[#2D1E1B]">Cấu hình Ca làm việc &amp; Chi nhánh</h2>
            <p className="text-xs text-[#8D6E63]">Ca làm việc và chi nhánh đối tác</p>
          </div>

          {/* Ca làm việc */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#4E342E]">Ca làm việc</span>
              <button
                onClick={() => {
                  setEditingShift(null);
                  setShiftName('');
                  setShiftActive(true);
                  setShowShiftModal(true);
                }}
                className="text-xs font-semibold text-[#4E342E] hover:underline cursor-pointer"
              >
                + Thêm ca
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {shifts.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setEditingShift(s);
                    setShiftName(s.name);
                    setShiftActive(s.isActive);
                    setShowShiftModal(true);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer ${
                    s.isActive
                      ? 'bg-[#FAF6F2] border-[#E6DDD8] text-[#4E342E] hover:bg-[#F3ECE6]'
                      : 'bg-gray-100 border-gray-200 text-gray-400 line-through'
                  }`}
                >
                  <span>{s.name}</span>
                  <Pencil className="w-3 h-3 opacity-60" />
                </button>
              ))}
            </div>
          </div>

          <hr className="border-[#EFE8E3]" />

          {/* Chi nhánh đối tác */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#4E342E]">Chi nhánh đối tác</span>
              <button
                onClick={() => {
                  setEditingBranch(null);
                  setBranchName('');
                  setBranchNote('');
                  setBranchActive(true);
                  setShowBranchModal(true);
                }}
                className="text-xs font-semibold text-[#4E342E] hover:underline cursor-pointer"
              >
                + Thêm chi nhánh
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {branches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setEditingBranch(b);
                    setBranchName(b.name);
                    setBranchNote(b.note ?? '');
                    setBranchActive(b.isActive);
                    setShowBranchModal(true);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer ${
                    b.isActive
                      ? 'bg-[#FAF6F2] border-[#E6DDD8] text-[#4E342E] hover:bg-[#F3ECE6]'
                      : 'bg-gray-100 border-gray-200 text-gray-400 line-through'
                  }`}
                >
                  <span>{b.name}</span>
                  <Pencil className="w-3 h-3 opacity-60" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* User Modal */}
      {showUserModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2D1E1B]">
                {editingUser ? `Cập nhật ${editingUser.fullName}` : 'Thêm tài khoản nhân viên'}
              </h2>
              <button
                onClick={() => setShowUserModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#FAF6F2] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveUser} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={uFullName}
                  onChange={(e) => setUFullName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                />
              </div>
              {!editingUser && (
                <div>
                  <label className="block text-xs font-semibold text-[#4E342E] mb-1">Tên đăng nhập *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={uUsername}
                    onChange={(e) => setUUsername(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">
                  {editingUser ? 'Mật khẩu mới (để trống nếu giữ nguyên)' : 'Mật khẩu *'}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  minLength={6}
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">Vai trò *</label>
                <select
                  value={uRole}
                  onChange={(e) => setURole(e.target.value as UserRole)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-sm bg-white"
                >
                  <option value="STAFF">Nhân viên - STAFF</option>
                  <option value="ADMIN">Chủ quán - ADMIN</option>
                </select>
              </div>
              {editingUser && (
                <label className="flex items-center gap-2 text-xs text-[#4E342E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={uActive}
                    onChange={(e) => setUActive(e.target.checked)}
                    className="rounded accent-[#4E342E]"
                  />
                  <span>Tài khoản đang hoạt động</span>
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUserModal(false)}
                  className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="px-5 py-2 rounded-full bg-[#4E342E] text-white text-xs font-semibold cursor-pointer"
                >
                  {savingUser ? 'Đang lưu...' : 'Lưu tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Shift Modal */}
      {showShiftModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-sm">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2D1E1B]">
                {editingShift ? 'Sửa ca làm việc' : 'Thêm ca làm việc'}
              </h2>
              <button onClick={() => setShowShiftModal(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveShift} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">Tên ca *</label>
                <input
                  type="text"
                  required
                  value={shiftName}
                  onChange={(e) => setShiftName(e.target.value)}
                  placeholder="Ví dụ: Ca B"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                />
              </div>
              {editingShift && (
                <label className="flex items-center gap-2 text-xs text-[#4E342E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shiftActive}
                    onChange={(e) => setShiftActive(e.target.checked)}
                    className="rounded accent-[#4E342E]"
                  />
                  <span>Đang sử dụng</span>
                </label>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowShiftModal(false)}
                  className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-[#4E342E] text-white text-xs font-semibold cursor-pointer"
                >
                  Lưu ca
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Branch Modal */}
      {showBranchModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-sm">
            <div className="px-6 py-4 border-b border-[#EAE2DC] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#2D1E1B]">
                {editingBranch ? 'Sửa chi nhánh' : 'Thêm chi nhánh'}
              </h2>
              <button onClick={() => setShowBranchModal(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveBranch} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">Tên chi nhánh *</label>
                <input
                  type="text"
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">Ghi chú</label>
                <input
                  type="text"
                  value={branchNote}
                  onChange={(e) => setBranchNote(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD3CC] text-sm"
                />
              </div>
              {editingBranch && (
                <label className="flex items-center gap-2 text-xs text-[#4E342E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={branchActive}
                    onChange={(e) => setBranchActive(e.target.checked)}
                    className="rounded accent-[#4E342E]"
                  />
                  <span>Đang hoạt động</span>
                </label>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBranchModal(false)}
                  className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-[#4E342E] text-white text-xs font-semibold cursor-pointer"
                >
                  Lưu chi nhánh
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Delete User Confirmation Modal */}
      {deletingUser && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE2DC] shadow-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-base font-bold text-[#2D1E1B]">Xác nhận xóa tài khoản</h2>
            <p className="text-sm text-[#5D4037]">
              Bạn có chắc chắn muốn xóa tài khoản <strong>{deletingUser.fullName}</strong> (<code>@{deletingUser.username}</code>) không?
            </p>
            <p className="text-xs text-[#8D6E63]">
              Lưu ý: Nếu tài khoản đã có lịch sử lập phiếu hoặc thao tác hệ thống, hãy tắt trạng thái hoạt động thay vì xóa để bảo toàn dữ liệu kiểm kê.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingUserBusy}
                onClick={() => setDeletingUser(null)}
                className="px-4 py-2 rounded-full border border-[#DDD3CC] text-xs font-semibold text-[#5D4037] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deletingUserBusy}
                onClick={handleDeleteUser}
                className="px-5 py-2 rounded-full bg-[#C62828] hover:bg-red-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {deletingUserBusy ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
