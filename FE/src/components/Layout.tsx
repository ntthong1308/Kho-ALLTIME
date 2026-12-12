import React from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  ArrowLeftRight,
  Boxes,
  Coffee,
  CupSoda,
  FileSpreadsheet,
  FileText,
  LogOut,
  Package,
  Scale,
  UserCircle2,
  Users,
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
    label: 'Kho tổng',
    title: 'Kho tổng & Đặt hàng',
    icon: Boxes,
  },
  {
    to: '/bar-stock',
    label: 'Kho pha chế',
    title: 'Kho pha chế (Nhận hàng xuất từ Kho tổng)',
    icon: CupSoda,
    adminOnly: true,
  },
  {
    to: '/transactions',
    label: 'Tạo phiếu',
    title: 'Tạo phiếu Xuất / Nhập / Kiểm kê',
    icon: FileText,
  },
  {
    to: '/loans',
    label: 'Mượn – Trả',
    title: 'Sổ Mượn – Trả chi nhánh',
    icon: ArrowLeftRight,
  },
  {
    to: '/reports',
    label: 'Báo cáo & Thẻ kho',
    title: 'Báo cáo Xuất Nhập & Thẻ kho',
    icon: FileSpreadsheet,
    adminOnly: true,
  },
  {
    to: '/products',
    label: 'Danh mục hàng',
    title: 'Danh mục nguyên liệu',
    icon: Package,
    adminOnly: true,
  },
  {
    to: '/recipes',
    label: 'Món & Công thức',
    title: 'Quản lý Món & Công thức định mức',
    icon: Coffee,
    adminOnly: true,
  },
  {
    to: '/variance',
    label: 'Đối chiếu Hao hụt',
    title: 'Đối chiếu Hao hụt (Công thức vs. Xuất kho)',
    icon: Scale,
    adminOnly: true,
  },
  {
    to: '/admin',
    label: 'Nhân viên & Quyền',
    title: 'Nhân viên, Ca làm việc & Phân quyền',
    icon: Users,
    adminOnly: true,
  },
];

export const Layout: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const isAdmin = user?.role === 'ADMIN';
  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
    ) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-[#FAF8F6] text-[#2D1E1B]">
      {/* Left Sidebar (240px, White background per mockup) */}
      <aside className="w-[240px] shrink-0 bg-white border-r border-[#EAE2DC] flex flex-col justify-between sticky top-0 h-screen">
        <div>
          <div className="px-5 py-5 flex items-center gap-3">
            <img
              src="/logo-alltime.jpg"
              alt="KHO ALL TIME"
              className="w-10 h-10 rounded-xl object-cover shadow-sm border border-[#EAE2DC] shrink-0"
            />
            <div>
              <div className="font-bold tracking-tight text-sm text-[#2D1E1B]">KHO ALL TIME</div>
              <div className="text-[11px] text-[#8D6E63]">Quản lý Xuất Nhập Tồn</div>
            </div>
          </div>

          <nav className="px-3 pt-2 space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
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
        <div className="px-4 py-3 border-t border-[#EFE8E3] flex items-center justify-between gap-2">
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
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-[#EAE2DC] px-7 flex items-center justify-between sticky top-0 z-10">
          <h1 className="text-lg font-bold text-[#2D1E1B]">{currentNav.title}</h1>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-6 max-w-[1400px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
