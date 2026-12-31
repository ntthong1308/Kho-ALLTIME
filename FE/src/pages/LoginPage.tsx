import React, { useState } from 'react';
import { Eye, EyeOff, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../api/client';

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  // Register state
  const [regFullName, setRegFullName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [regError, setRegError] = useState<string | null>(null);
  const [regLoading, setRegLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      await login(loginUsername, loginPassword);
    } catch (err) {
      setLoginError(err instanceof ApiError ? err.message : 'Không thể đăng nhập.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    if (regPassword !== regConfirm) {
      setRegError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setRegLoading(true);
    try {
      await register(regFullName, regUsername, regPassword);
    } catch (err) {
      setRegError(err instanceof ApiError ? err.message : 'Không thể đăng ký tài khoản.');
    } finally {
      setRegLoading(false);
    }
  };

  return (
    <div
      className="relative min-h-screen flex flex-col justify-center items-center p-4 sm:p-6 bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: "url('/bg-alltime.jpg')" }}
    >
      <div className="absolute inset-0 bg-[#1F1512]/55 backdrop-blur-[2px]" />

      <div className="relative z-10 w-full max-w-[440px]">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <img
            src="/logo-alltime.jpg"
            alt="KHO ALL TIME"
            className="w-16 h-16 rounded-2xl object-cover shadow-lg mx-auto mb-3 border border-white/40"
          />
          <h1 className="text-xl font-bold tracking-wide text-white drop-shadow-sm">KHO ALL TIME</h1>
          <p className="text-xs text-white/85 mt-1 drop-shadow-sm">
            Hệ thống Quản lý Xuất Nhập Tồn &amp; Sổ Mượn Trả Chi Nhánh
          </p>
        </div>

        {mode === 'login' ? (
          /* Hình 1: Đăng nhập */
          <div className="bg-white/95 backdrop-blur-md rounded-2xl border border-white/50 shadow-2xl p-5 sm:p-7">
            <h2 className="text-lg font-bold text-[#2D1E1B]">Đăng nhập hệ thống</h2>
            <p className="text-xs text-[#8D6E63] mt-0.5 mb-5">
              Truy cập kho tổng và lập phiếu xuất nhập theo ca làm việc
            </p>

            {loginError && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                {loginError}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1.5">
                  Tên đăng nhập / Email
                </label>
                <input
                  type="text"
                  required
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD3CC] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20 focus:border-[#4E342E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1.5">
                  Mật khẩu
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[#DDD3CC] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20 focus:border-[#4E342E]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8D6E63] hover:text-[#4E342E] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center text-xs">
                <label className="flex items-center gap-2 text-[#5D4037] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded accent-[#4E342E]"
                  />
                  <span>Ghi nhớ đăng nhập</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={loginLoading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#4E342E] hover:bg-[#3E2723] text-white font-bold text-xs tracking-wider uppercase transition-colors disabled:opacity-60 cursor-pointer"
              >
                {loginLoading ? 'Đang đăng nhập...' : 'ĐĂNG NHẬP'}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-[#EFE8E4] text-center text-xs text-[#8D6E63]">
              Chưa có tài khoản?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setRegError(null);
                }}
                className="font-bold text-[#4E342E] hover:underline cursor-pointer"
              >
                Đăng ký ngay
              </button>
            </div>
          </div>
        ) : (
          /* Hình 2: Đăng ký */
          <div className="bg-white/95 backdrop-blur-md rounded-2xl border border-white/50 shadow-2xl p-5 sm:p-7">
            <h2 className="text-lg font-bold text-[#2D1E1B]">Đăng ký tài khoản mới</h2>
            <p className="text-xs text-[#8D6E63] mt-0.5 mb-5">
              Dành cho nhân viên pha chế hoặc quản lý kho mới nhận ca
            </p>

            {regError && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                {regError}
              </div>
            )}

            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">Họ và tên</label>
                <input
                  type="text"
                  required
                  value={regFullName}
                  onChange={(e) => setRegFullName(e.target.value)}
                  placeholder="Khang"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD3CC] text-sm focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20 focus:border-[#4E342E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">
                  Tên đăng nhập
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  placeholder="Ví dụ: khang.caA2"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD3CC] text-sm focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20 focus:border-[#4E342E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">Mật khẩu</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD3CC] text-sm focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20 focus:border-[#4E342E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E342E] mb-1">
                  Xác nhận mật khẩu
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regConfirm}
                  onChange={(e) => setRegConfirm(e.target.value)}
                  placeholder="Nhập lại mật khẩu"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD3CC] text-sm focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20 focus:border-[#4E342E]"
                />
              </div>

              <div className="flex items-start gap-2 rounded-xl bg-[#F5EFEA] px-3.5 py-2.5 text-xs text-[#5D4037]">
                <Info className="w-4 h-4 shrink-0 text-[#4E342E] mt-0.5" />
                <span>
                  Tài khoản mới mặc định quyền Nhân viên - <strong>STAFF</strong>. Chủ quán sẽ duyệt hoặc gán ca làm việc.
                </span>
              </div>

              <button
                type="submit"
                disabled={regLoading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#4E342E] hover:bg-[#3E2723] text-white font-bold text-xs tracking-wider uppercase transition-colors disabled:opacity-60 cursor-pointer"
              >
                {regLoading ? 'Đang tạo tài khoản...' : 'ĐĂNG KÝ TÀI KHOẢN'}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-[#EFE8E4] text-center text-xs text-[#8D6E63]">
              Đã có tài khoản?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setLoginError(null);
                }}
                className="font-bold text-[#4E342E] hover:underline cursor-pointer"
              >
                Quay lại đăng nhập
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
