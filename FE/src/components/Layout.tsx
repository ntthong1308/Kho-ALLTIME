import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  ArrowLeftRight,
  Boxes,
  Coffee,
  CupSoda,
  FileSpreadsheet,
  FileText,
  LogOut,
  Menu,
  Package,
  Scale,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface NavItem {
  to: string;
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    to: '/',
    label: 'Kho Tổng',
    title: 'Kho Tổng',
    icon: Boxes,
  },
  {
    to: '/bar-stock',
    label: 'Kho Pha Chế',
    title: 'Kho Pha Chế',
    icon: CupSoda,
    adminOnly: true,
  },
  {
    to: '/transactions',
    label: 'Tạo Phiếu',
    title: 'Tạo Phiếu',
    icon: FileText,
  },
  {
    to: '/loans',
    label: 'Mượn – Trả',
    title: 'Mượn – Trả',
    icon: ArrowLeftRight,
  },
  {
    to: '/reports',
    label: 'Báo Cáo & Thẻ Kho',
    title: 'Báo Cáo & Thẻ Kho',
    icon: FileSpreadsheet,
    adminOnly: true,
  },
  // Tạm ẩn chức năng Biểu Đồ & Tổng Quan (bỏ comment để bật lại khi cần)
  // {
  //   to: '/dashboard',
  //   label: 'Biểu Đồ & Tổng Quan',
  //   title: 'Biểu Đồ & Tổng Quan',
  //   icon: BarChart3,
  //   adminOnly: true,
  // },
  {
    to: '/products',
    label: 'Danh Mục Hàng',
    title: 'Danh Mục Hàng',
    icon: Package,
    adminOnly: true,
  },
  {
    to: '/recipes',
    label: 'Món & Công Thức',
    title: 'Món & Công Thức',
    icon: Coffee,
    adminOnly: true,
  },
  {
    to: '/variance',
    label: 'Đối Chiếu Hao Hụt',
    title: 'Đối Chiếu Hao Hụt',
    icon: Scale,
    adminOnly: true,
  },
  {
    to: '/admin',
    label: 'Phân Quyền',
    title: 'Phân Quyền',
    icon: Users,
    adminOnly: true,
  },
];

export const Layout: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdmin = user?.role === 'ADMIN';
  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
    ) ?? NAV_ITEMS[0];

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const renderSidebarContent = (isMobile = false) => (
    <>
      <div className="flex-1 overflow-y-auto">
        <div className="px-5 py-4 sm:py-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo-alltime.jpg"
              alt="KHO ALL TIME"
              className="w-10 h-10 rounded-xl object-cover shadow-sm border border-[#EAE2DC] shrink-0"
            />
            <div className="min-w-0">
              <div className="font-bold tracking-tight text-sm text-[#2D1E1B] truncate">
                KHO ALL TIME
              </div>
              <div className="text-[11px] text-[#8D6E63] truncate">Quản lý Xuất Nhập Tồn</div>
            </div>
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Đóng menu"
              className="p-1.5 rounded-lg text-[#795548] hover:bg-[#FAF6F2] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <nav className="px-3 pt-1 pb-3 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#4E342E] text-white shadow-sm'
                      : 'text-[#5D4037] hover:bg-[#FAF6F2] hover:text-[#4E342E]'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* User Info & Logout at bottom-left */}
      <div className="px-4 py-3 border-t border-[#EFE8E3] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <UserCircle2 className="w-5 h-5 text-[#4E342E] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#2D1E1B] truncate">{user?.fullName}</div>
            <div className="text-[10px] text-[#8D6E63]">
              {user?.role === 'ADMIN' ? 'Chủ quán (ADMIN)' : 'Nhân viên (STAFF)'}
            </div>
          </div>
        </div>
        <button
          onClick={logout}
          title="Đăng xuất"
          className="p-1.5 rounded-lg hover:bg-[#FAF6F2] text-[#795548] hover:text-[#4E342E] shrink-0 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex bg-[#FAF8F6] text-[#2D1E1B]">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex w-[240px] shrink-0 bg-white border-r border-[#EAE2DC] flex-col justify-between sticky top-0 h-screen">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile & Tablet Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[265px] max-w-[82vw] bg-white border-r border-[#EAE2DC] flex flex-col justify-between h-full shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col lg:h-screen lg:overflow-hidden">
        {/* Top Bar */}
        <header className="h-14 sm:h-16 shrink-0 bg-white border-b border-[#EAE2DC] px-3.5 sm:px-6 lg:px-7 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              className="lg:hidden p-2 -ml-1 rounded-xl border border-[#EAE2DC] bg-[#FAF8F6] text-[#4E342E] hover:bg-[#F3ECE6] shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <img
              src="/logo-alltime.jpg"
              alt="KHO ALL TIME"
              className="lg:hidden w-8 h-8 rounded-lg object-cover border border-[#EAE2DC] shrink-0"
            />
            <h1 className="text-sm sm:text-base lg:text-lg font-bold text-[#2D1E1B] truncate">
              {currentNav.title}
            </h1>
          </div>

          <div className="flex lg:hidden items-center gap-2 shrink-0">
            <span className="hidden sm:inline-block text-xs font-medium text-[#5D4037] max-w-[140px] truncate">
              {user?.fullName}
            </span>
            <button
              type="button"
              onClick={logout}
              title="Đăng xuất"
              className="p-2 rounded-xl border border-[#EAE2DC] text-[#795548] hover:bg-[#FAF6F2] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 min-h-0 flex flex-col p-3 sm:p-5 lg:p-6 max-w-[1400px] w-full mx-auto min-w-0 lg:overflow-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
