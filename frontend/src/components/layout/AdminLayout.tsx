import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Cpu,
  Factory,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { formatDateDisplay } from '@garment/shared';
import { useAuth } from '../../context/AuthContext';

const primaryNav = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/orders', label: 'Orders', icon: ClipboardList },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/employees', label: 'Employees', icon: UserCheck },
  { to: '/admin/attendance', label: 'Attendance', icon: CalendarCheck },
];

const secondaryNav = [
  { to: '/admin/machines', label: 'Machines', icon: Cpu },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

const PAGE_TITLES: Array<{ match: string; title: string; subtitle: string }> = [
  { match: '/admin/dashboard', title: 'Dashboard', subtitle: 'Overview & production analytics' },
  { match: '/admin/orders/', title: 'Order Details', subtitle: 'Production timeline & stage updates' },
  { match: '/admin/orders', title: 'Orders', subtitle: 'Manage garment lots & production flow' },
  { match: '/admin/customers/', title: 'Customer Profile', subtitle: 'Order history & volume' },
  { match: '/admin/customers', title: 'Customers', subtitle: 'Client directory & accounts' },
  { match: '/admin/employees/', title: 'Employee Profile', subtitle: 'Attendance & staff record' },
  { match: '/admin/employees', title: 'Employees', subtitle: 'Designers, operators & staff' },
  { match: '/admin/attendance', title: 'Attendance', subtitle: 'Daily logs & biometric import' },
  { match: '/admin/machines', title: 'Embroidery Machines', subtitle: 'Daily monitor photos, stitch counts & operators' },
  { match: '/admin/reports', title: 'Reports & Export', subtitle: 'Excel & PDF analytics' },
  { match: '/admin/settings', title: 'Settings', subtitle: 'Company, shift rules & backups' },
];

export const AdminLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const currentMeta =
    PAGE_TITLES.find((p) => location.pathname.startsWith(p.match)) || PAGE_TITLES[0];

  const liveDateStr = formatDateDisplay(now);
  const liveTimeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const renderDesktopNavItem = (item: (typeof primaryNav)[number]) => (
    <NavLink
      key={item.to}
      to={item.to}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
          collapsed ? 'justify-center' : ''
        } ${
          isActive
            ? 'bg-indigo-600 text-white shadow-sm'
            : 'text-slate-300 hover:bg-white/10 hover:text-white'
        }`
      }
    >
      <item.icon className="h-5 w-5 shrink-0" />
      {!collapsed && <span className="truncate">{item.label}</span>}
      {collapsed && (
        <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-elevated transition-opacity group-hover:opacity-100">
          {item.label}
        </span>
      )}
    </NavLink>
  );

  return (
    <div className="flex min-h-[100dvh] bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-800/40 bg-[#172554] text-white transition-all duration-200 lg:flex ${
          collapsed ? 'w-[4.75rem]' : 'w-64'
        }`}
      >
        {/* Brand + Collapse Toggle */}
        <div
          className={`flex h-16 items-center border-b border-white/10 px-4 ${
            collapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-sm">
              <Factory className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-white">GarmentFlow</p>
                <p className="truncate text-[11px] font-medium text-indigo-200/80">Enterprise ERP</p>
              </div>
            )}
          </div>

          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              title="Collapse sidebar"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            title="Expand sidebar"
            className="mx-auto mt-3 flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-slate-200 transition hover:bg-white/20"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}

        <nav className="flex-1 space-y-1 px-3 py-4">
          {primaryNav.map(renderDesktopNavItem)}
          <div className="my-3 border-t border-white/10" />
          {secondaryNav.map(renderDesktopNavItem)}
        </nav>

        <div className="border-t border-white/10 p-3">
          {!collapsed && (
            <div className="mb-2.5 rounded-xl bg-white/5 px-3 py-2.5">
              <p className="truncate text-xs font-semibold text-white">{user?.fullName}</p>
              <p className="truncate text-[11px] text-indigo-200/75">@{user?.username} · Admin</p>
            </div>
          )}
          <button
            type="button"
            onClick={logout}
            title={collapsed ? 'Logout' : undefined}
            className={`flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-white/10 px-3 text-xs font-semibold text-slate-100 transition hover:bg-red-600 hover:text-white`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Professional Desktop Top Bar */}
        <header className="sticky top-0 z-30 hidden h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-6 backdrop-blur-md lg:flex">
          <div>
            <h2 className="text-base font-bold text-slate-900">{currentMeta.title}</h2>
            <p className="text-xs text-slate-500">{currentMeta.subtitle}</p>
          </div>

          <div className="flex items-center gap-4">
            <div className="tabular-nums flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-600">
              <Clock className="h-3.5 w-3.5 text-indigo-600" />
              <span>{liveDateStr}</span>
              <span className="text-slate-300">•</span>
              <span>{liveTimeStr}</span>
            </div>

            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white py-1 pl-1.5 pr-3">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#172554] text-xs font-bold text-white">
                {user?.fullName?.slice(0, 1).toUpperCase() || 'A'}
              </div>
              <div className="leading-tight">
                <p className="text-xs font-semibold text-slate-900">{user?.fullName}</p>
                <p className="text-[10px] font-medium text-slate-500">Administrator</p>
              </div>
            </div>
          </div>
        </header>

        {/* Mobile Header (iOS Notch & Dynamic Island Safe) */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#172554] px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white shadow-sm lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500">
              <Factory className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight">{currentMeta.title}</p>
              <p className="tabular-nums truncate text-[11px] text-indigo-200">
                {liveDateStr} · {liveTimeStr}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Open menu"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white active:scale-95"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        {/* Mobile Slide-Over More Menu */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <div className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-[#172554] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] text-white shadow-2xl">
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <p className="font-bold">{user?.fullName}</p>
                  <p className="text-xs text-indigo-200">Administrator</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close menu"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-1">
                {[...primaryNav, ...secondaryNav].map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition ${
                        isActive ? 'bg-indigo-600 text-white' : 'text-slate-200 hover:bg-white/10'
                      }`
                    }
                  >
                    <item.icon className="h-5 w-5" />
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </nav>
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  logout();
                }}
                className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 p-3.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:p-6 lg:pb-8">
          <div className="animate-fade-in">
            <Outlet />
          </div>
        </main>

        {/* Mobile Bottom Navigation (iPhone Home Indicator Safe) */}
        <nav className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-[max(0.35rem,env(safe-area-inset-bottom))] backdrop-blur-md shadow-lg lg:hidden">
          {primaryNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative flex min-h-[50px] flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold transition active:scale-95 xs:text-[11px] ${
                  isActive ? 'text-indigo-600' : 'text-slate-500'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute top-0 h-0.5 w-8 rounded-full bg-indigo-600" />
                  )}
                  <item.icon className={`h-5 w-5 ${isActive ? 'stroke-[2.4]' : ''}`} />
                  <span className="max-w-full truncate px-1">{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
};
