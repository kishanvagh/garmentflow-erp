import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Edit2, LayoutGrid, List, Plus, Search } from 'lucide-react';
import {
  formatDateDisplay,
  OrderDTO,
  OrderStatus,
  PRODUCTION_STAGES_ORDER,
  ProductionStageName,
} from '@garment/shared';
import { apiRequest } from '../../services/api';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { ProgressBar } from '../../components/common/ProgressBar';
import { OrderStatusBadge, StageBadge } from '../../components/common/StatusBadge';
import { OrderFormModal } from '../../components/orders/OrderFormModal';

export const OrdersPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') || '');
  const [stageFilter, setStageFilter] = useState<string>(searchParams.get('stage') || '');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<OrderDTO | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      if (stageFilter) qs.set('stage', stageFilter);
      const res = await apiRequest<{ orders: OrderDTO[] }>(`/orders?${qs.toString()}`);
      setOrders(res.orders);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, stageFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadOrders();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadOrders]);

  const handleStageFilterChange = (val: string) => {
    setStageFilter(val);
    const next = new URLSearchParams(searchParams);
    if (val) next.set('stage', val);
    else next.delete('stage');
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Order Management</h1>
          <p className="text-sm text-slate-500">
            Track lots from customer receipt through cloth, machine, stitching, and delivery
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="hidden rounded-xl border border-slate-200 bg-white p-1 lg:flex">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title="Table view"
              className={`rounded-lg p-2 transition ${
                viewMode === 'table'
                  ? 'bg-[#172554] text-white'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              title="Card view"
              className={`rounded-lg p-2 transition ${
                viewMode === 'cards'
                  ? 'bg-[#172554] text-white'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingOrder(null);
              setModalOpen(true);
            }}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            New Order
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name, lot number, design number..."
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm transition focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
            />
          </div>

          <select
            value={stageFilter}
            onChange={(e) => handleStageFilterChange(e.target.value as ProductionStageName | '')}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-indigo-600 focus:outline-none"
          >
            <option value="">All Production Stages</option>
            {PRODUCTION_STAGES_ORDER.map((stage) => (
              <option key={stage} value={stage}>
                {stage}
              </option>
            ))}
          </select>
        </div>

        {/* Status Pill Filters */}
        <div className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 sm:flex-wrap">
          {[
            { label: 'All Orders', value: '' },
            { label: 'Not Started', value: 'Not Started' },
            { label: 'In Progress', value: 'In Progress' },
            { label: 'Completed', value: 'Completed' },
          ].map((pill) => (
            <button
              key={pill.label}
              type="button"
              onClick={() => setStatusFilter(pill.value as OrderStatus | '')}
              className={`min-h-[44px] shrink-0 rounded-full px-4 text-xs font-semibold transition sm:min-h-[38px] ${
                statusFilter === pill.value
                  ? 'bg-[#172554] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      <ErrorBanner error={error} onRetry={loadOrders} />

      {loading && orders.length === 0 ? (
        <LoadingState label="Loading orders..." variant="table" />
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-card">
          <p className="text-base font-semibold text-slate-800">No matching orders found</p>
          <p className="mt-1 text-sm text-slate-500">
            Create a new garment order or clear your active search filters.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          {viewMode === 'table' && (
            <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-card lg:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">Customer &amp; Lot</th>
                    <th className="px-4 py-3.5">Design &amp; Item</th>
                    <th className="px-4 py-3.5">Pieces</th>
                    <th className="px-4 py-3.5">Stage &amp; Status</th>
                    <th className="px-4 py-3.5">Progress</th>
                    <th className="px-4 py-3.5">Last Updated</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((order) => (
                    <tr key={order._id} className="transition hover:bg-slate-50/80">
                      <td className="px-4 py-3.5">
                        <Link
                          to={`/admin/orders/${order._id}`}
                          className="font-bold text-slate-900 hover:text-indigo-600"
                        >
                          {order.customerName}
                        </Link>
                        <p className="text-xs font-semibold text-slate-500">
                          Lot {order.lotNumber}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-800">{order.itemName}</p>
                        <p className="text-xs text-slate-500">D No: {order.designNumber}</p>
                      </td>
                      <td className="tabular-nums px-4 py-3.5 font-bold text-slate-900">
                        {order.totalPieces}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1">
                          <StageBadge stage={order.currentStage} />
                          <OrderStatusBadge status={order.status} />
                        </div>
                      </td>
                      <td className="w-44 px-4 py-3.5">
                        <ProgressBar percentage={order.progressPercentage} />
                      </td>
                      <td className="tabular-nums px-4 py-3.5 text-xs font-medium text-slate-500">
                        {formatDateDisplay(order.updatedAt)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOrder(order);
                              setModalOpen(true);
                            }}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                          >
                            Edit
                          </button>
                          <Link
                            to={`/admin/orders/${order._id}`}
                            className="rounded-lg bg-[#172554] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-600"
                          >
                            Open
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Responsive Cards (Mobile always, or Desktop when card view selected) */}
          <div
            className={`grid gap-3.5 sm:grid-cols-2 ${
              viewMode === 'cards' ? 'lg:grid-cols-3' : 'lg:hidden'
            }`}
          >
            {orders.map((order) => (
              <div
                key={order._id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition hover:border-indigo-200 hover:shadow-elevated"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/admin/orders/${order._id}`} className="min-w-0 flex-1">
                      <h3 className="truncate text-base font-bold text-slate-900">
                        {order.customerName}
                      </h3>
                      <p className="text-xs font-semibold text-indigo-600">
                        Lot {order.lotNumber} · D No {order.designNumber}
                      </p>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingOrder(order);
                        setModalOpen(true);
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                  </div>

                  <Link to={`/admin/orders/${order._id}`} className="mt-3 block space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-700">{order.itemName}</span>
                      <span className="tabular-nums font-bold text-slate-900">
                        {order.totalPieces} pcs
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StageBadge stage={order.currentStage} />
                      <OrderStatusBadge status={order.status} />
                    </div>
                    <ProgressBar percentage={order.progressPercentage} />
                  </Link>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="tabular-nums text-xs text-slate-500">
                    Updated: {formatDateDisplay(order.updatedAt)}
                  </span>
                  <Link
                    to={`/admin/orders/${order._id}`}
                    className="text-xs font-bold text-indigo-600 hover:underline"
                  >
                    Open Workflow →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <OrderFormModal
        open={modalOpen}
        editingOrder={editingOrder}
        onClose={() => setModalOpen(false)}
        onSaved={() => void loadOrders()}
      />
    </div>
  );
};
