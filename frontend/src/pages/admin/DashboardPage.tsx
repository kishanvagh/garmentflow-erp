import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cpu,
  Plus,
  RefreshCw,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  DashboardSummaryDTO,
  formatDateDisplay,
  PRODUCTION_STAGES_ORDER,
} from '@garment/shared';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { ProgressBar } from '../../components/common/ProgressBar';
import { OrderStatusBadge, StageBadge } from '../../components/common/StatusBadge';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardSummaryDTO>('/dashboard/summary');
      setData(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  if (loading && !data) {
    return <LoadingState label="Syncing dashboard metrics from MongoDB Atlas..." variant="cards" />;
  }

  const now = new Date();
  const greeting =
    now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening';

  const cards = data
    ? [
        {
          label: 'Total Orders',
          value: data.cards.totalOrders,
          icon: ClipboardList,
          iconClass: 'bg-indigo-50 text-indigo-600',
          to: '/admin/orders',
        },
        {
          label: 'In Progress',
          value: data.cards.inProgressOrders,
          icon: Clock,
          iconClass: 'bg-amber-50 text-amber-600',
          to: '/admin/orders?status=In%20Progress',
        },
        {
          label: 'Completed',
          value: data.cards.completedOrders,
          icon: CheckCircle2,
          iconClass: 'bg-emerald-50 text-emerald-600',
          to: '/admin/orders?status=Completed',
        },
        {
          label: 'Delivered This Month',
          value: data.cards.deliveredThisMonth,
          icon: Truck,
          iconClass: 'bg-blue-50 text-blue-600',
          to: '/admin/reports',
        },
        {
          label: 'Total Customers',
          value: data.cards.totalCustomers,
          icon: Users,
          iconClass: 'bg-slate-100 text-slate-700',
          to: '/admin/customers',
        },
        {
          label: 'Total Employees',
          value: data.cards.totalEmployees,
          icon: UserCheck,
          iconClass: 'bg-violet-50 text-violet-600',
          to: '/admin/employees',
        },
      ]
    : [];

  const totalOrders = data?.cards.totalOrders || 0;
  const completedOrders = data?.cards.completedOrders || 0;
  const inProgressOrders = data?.cards.inProgressOrders || 0;
  const completionRate = totalOrders > 0 ? Math.round((completedOrders / totalOrders) * 100) : 0;

  // SVG Donut calculation
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const completedArc = totalOrders > 0 ? (completedOrders / totalOrders) * circumference : 0;
  const inProgressArc = totalOrders > 0 ? (inProgressOrders / totalOrders) * circumference : 0;

  const maxStageCount = data
    ? Math.max(1, ...PRODUCTION_STAGES_ORDER.map((s) => data.stageCounts[s] ?? 0))
    : 1;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Production Command Center
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {greeting}, {user?.fullName || 'Administrator'}
          </h1>
          <p className="tabular-nums mt-1 text-sm text-slate-500">
            Today is {formatDateDisplay(now)} · Live synchronization with MongoDB Atlas
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void fetchDashboard()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            to="/admin/machines"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Cpu className="h-4 w-4 text-indigo-600" />
            Machines
          </Link>
          <Link
            to="/admin/orders"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Manage Orders
          </Link>
        </div>
      </div>

      <ErrorBanner error={error} onRetry={fetchDashboard} />

      {data && (
        <>
          {/* 6 KPI Statistic Cards */}
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-6">
            {cards.map((card) => (
              <Link
                key={card.label}
                to={card.to}
                className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition-all duration-150 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-elevated"
              >
                <div className="flex items-center justify-between">
                  <div className={`inline-flex rounded-xl p-2.5 ${card.iconClass}`}>
                    <card.icon className="h-5 w-5" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
                </div>
                <p className="tabular-nums mt-4 text-2xl font-bold tracking-tight text-slate-900">
                  {card.value}
                </p>
                <p className="mt-0.5 text-xs font-medium text-slate-500">{card.label}</p>
              </Link>
            ))}
          </div>

          {/* Analytics Row: Production Overview Donut + Stage Distribution Bar Chart */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Production Progress Overview */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Production Overview</h2>
                  <p className="text-xs text-slate-500">Overall order completion ratio</p>
                </div>
                <span className="tabular-nums rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                  {completionRate}% Done
                </span>
              </div>

              <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
                <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 112 112" className="h-32 w-32 -rotate-90">
                    <circle
                      cx="56"
                      cy="56"
                      r={radius}
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth="12"
                    />
                    <circle
                      cx="56"
                      cy="56"
                      r={radius}
                      fill="none"
                      stroke="#4F46E5"
                      strokeWidth="12"
                      strokeDasharray={`${inProgressArc} ${circumference}`}
                      strokeLinecap="round"
                    />
                    <circle
                      cx="56"
                      cy="56"
                      r={radius}
                      fill="none"
                      stroke="#16A34A"
                      strokeWidth="12"
                      strokeDasharray={`${completedArc} ${circumference}`}
                      strokeDashoffset={-inProgressArc}
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute text-center">
                    <p className="tabular-nums text-xl font-bold text-slate-900">{totalOrders}</p>
                    <p className="text-[10px] font-semibold uppercase text-slate-500">Total</p>
                  </div>
                </div>

                <div className="w-full space-y-2.5 text-sm">
                  <div className="flex items-center justify-between rounded-xl bg-emerald-50/70 px-3 py-2">
                    <span className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
                      Completed
                    </span>
                    <span className="tabular-nums font-bold text-emerald-800">
                      {completedOrders}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-indigo-50/70 px-3 py-2">
                    <span className="flex items-center gap-2 text-xs font-semibold text-indigo-900">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#4F46E5]" />
                      Active / Pending
                    </span>
                    <span className="tabular-nums font-bold text-indigo-800">
                      {inProgressOrders}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                    <span className="text-xs font-medium text-slate-600">Delivered This Month</span>
                    <span className="tabular-nums font-bold text-slate-900">
                      {data.cards.deliveredThisMonth}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Orders by Production Stage Chart */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Orders by Production Stage
                  </h2>
                  <p className="text-xs text-slate-500">
                    Click any stage to filter the Orders workspace
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {PRODUCTION_STAGES_ORDER.map((stage) => {
                  const count = data.stageCounts[stage] ?? 0;
                  const widthPct = count > 0 ? Math.max(8, Math.round((count / maxStageCount) * 100)) : 0;
                  const barColor =
                    stage === 'Completed'
                      ? 'bg-[#16A34A]'
                      : stage === 'Waiting for Cloth'
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#4F46E5]';

                  return (
                    <button
                      key={stage}
                      type="button"
                      onClick={() =>
                        navigate(`/admin/orders?stage=${encodeURIComponent(stage)}`)
                      }
                      className="group flex min-h-[44px] w-full flex-col justify-center gap-1 rounded-xl px-2 py-2 text-left transition hover:bg-slate-50 xs:flex-row xs:items-center xs:gap-3"
                    >
                      <span className="w-full truncate text-xs font-semibold text-slate-700 group-hover:text-indigo-700 xs:w-36 xs:shrink-0 sm:w-44">
                        {stage}
                      </span>
                      <div className="flex w-full items-center gap-2">
                        <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                        <span className="tabular-nums w-8 text-right text-xs font-bold text-slate-900">
                          {count}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Middle Row: Delayed Orders & Today's Employee Attendance */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Delayed Orders */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="rounded-lg bg-amber-50 p-1.5 text-amber-600">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Delayed Orders</h2>
                    <p className="text-xs text-slate-500">No production update for 7+ days</p>
                  </div>
                </div>
                <span className="tabular-nums rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700 border border-amber-200">
                  {data.delayedOrders.length}
                </span>
              </div>

              {data.delayedOrders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
                  <p className="text-sm font-medium text-slate-600">All active orders are on track</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Every pending lot was updated within the last 7 days.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {data.delayedOrders.map((o) => (
                    <Link
                      key={o._id}
                      to={`/admin/orders/${o._id}`}
                      className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 transition hover:bg-amber-50 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {o.customerName} · Lot {o.lotNumber}
                        </p>
                        <p className="tabular-nums mt-0.5 text-xs text-slate-600">
                          D No {o.designNumber} · {o.totalPieces} pcs · Updated{' '}
                          {formatDateDisplay(o.updatedAt)}
                        </p>
                      </div>
                      <StageBadge stage={o.currentStage} />
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Today's Employee Attendance Summary */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="rounded-lg bg-indigo-50 p-1.5 text-indigo-600">
                    <CalendarCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Employee Attendance Today
                    </h2>
                    <p className="tabular-nums text-xs text-slate-500">
                      {formatDateDisplay(data.attendanceToday.date)} ·{' '}
                      {data.attendanceToday.totalActiveEmployees} active staff
                    </p>
                  </div>
                </div>
                <Link
                  to="/admin/attendance"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Manage →
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                  <p className="text-xs font-semibold text-emerald-700">Present</p>
                  <p className="tabular-nums mt-1 text-2xl font-bold text-emerald-900">
                    {data.attendanceToday.present}
                  </p>
                </div>
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5">
                  <p className="text-xs font-semibold text-blue-700">Late</p>
                  <p className="tabular-nums mt-1 text-2xl font-bold text-blue-900">
                    {data.attendanceToday.late}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                  <p className="text-xs font-semibold text-amber-700">Half Day</p>
                  <p className="tabular-nums mt-1 text-2xl font-bold text-amber-900">
                    {data.attendanceToday.halfDay}
                  </p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5">
                  <p className="text-xs font-semibold text-red-700">Absent</p>
                  <p className="tabular-nums mt-1 text-2xl font-bold text-red-900">
                    {data.attendanceToday.absent}
                  </p>
                </div>
                <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:col-span-2">
                  <p className="text-xs font-semibold text-slate-600">Unmarked Active Staff</p>
                  <p className="tabular-nums mt-1 text-2xl font-bold text-slate-900">
                    {data.attendanceToday.unmarked}{' '}
                    <span className="text-sm font-medium text-slate-500">
                      / {data.attendanceToday.totalActiveEmployees}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Row: Recent Orders Table + Recently Added Customers */}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Recent Orders</h2>
                  <p className="text-xs text-slate-500">Latest lots updated in production</p>
                </div>
                <Link
                  to="/admin/orders"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  View All →
                </Link>
              </div>

              {data.recentOrders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                  No orders recorded yet. Create your first order from the Orders screen.
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="pb-3 pr-3">Customer &amp; Lot</th>
                          <th className="pb-3 pr-3">Stage</th>
                          <th className="pb-3 pr-3">Progress</th>
                          <th className="pb-3 text-right">Updated</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.recentOrders.map((o) => (
                          <tr key={o._id} className="group transition hover:bg-slate-50">
                            <td className="py-3 pr-3">
                              <Link
                                to={`/admin/orders/${o._id}`}
                                className="font-semibold text-slate-900 group-hover:text-indigo-600"
                              >
                                {o.customerName}
                              </Link>
                              <p className="text-xs text-slate-500">
                                Lot {o.lotNumber} · D No {o.designNumber} · {o.totalPieces} pcs
                              </p>
                            </td>
                            <td className="py-3 pr-3">
                              <div className="flex flex-col items-start gap-1">
                                <StageBadge stage={o.currentStage} />
                                <OrderStatusBadge status={o.status} />
                              </div>
                            </td>
                            <td className="w-36 py-3 pr-3">
                              <ProgressBar percentage={o.progressPercentage} />
                            </td>
                            <td className="tabular-nums py-3 text-right text-xs font-medium text-slate-500">
                              {formatDateDisplay(o.updatedAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="space-y-2.5 md:hidden">
                    {data.recentOrders.map((o) => (
                      <Link
                        key={o._id}
                        to={`/admin/orders/${o._id}`}
                        className="block rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 transition active:scale-[0.99]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-900">
                              {o.customerName}
                            </p>
                            <p className="text-xs text-slate-500">
                              Lot {o.lotNumber} · D No {o.designNumber} · {o.totalPieces} pcs
                            </p>
                          </div>
                          <span className="tabular-nums shrink-0 text-[11px] font-medium text-slate-400">
                            {formatDateDisplay(o.updatedAt)}
                          </span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <StageBadge stage={o.currentStage} />
                          <OrderStatusBadge status={o.status} />
                        </div>
                        <div className="mt-2.5">
                          <ProgressBar percentage={o.progressPercentage} />
                        </div>
                      </Link>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Recent Customers</h2>
                  <p className="text-xs text-slate-500">Newly added client accounts</p>
                </div>
                <Link
                  to="/admin/customers"
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  View All →
                </Link>
              </div>
              {data.recentCustomers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                  No customers added yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {data.recentCustomers.map((c) => (
                    <Link
                      key={c._id}
                      to={`/admin/customers/${c._id}`}
                      className="flex items-center justify-between rounded-xl border border-slate-200 p-3 transition hover:border-indigo-200 hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{c.name}</p>
                        <p className="text-xs text-slate-500">{c.phone}</p>
                      </div>
                      <span className="tabular-nums text-[11px] font-medium text-slate-400">
                        {formatDateDisplay(c.createdAt)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
