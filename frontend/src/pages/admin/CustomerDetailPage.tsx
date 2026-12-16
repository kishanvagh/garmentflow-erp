import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Phone } from 'lucide-react';
import { CustomerDTO, formatDateDisplay, OrderDTO } from '@garment/shared';
import { apiRequest } from '../../services/api';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { ProgressBar } from '../../components/common/ProgressBar';
import { OrderStatusBadge } from '../../components/common/StatusBadge';

interface CustomerDetailResponse {
  customer: CustomerDTO;
  stats: {
    totalOrders: number;
    completedOrders: number;
    inProgressOrders: number;
    totalPiecesOrdered: number;
  };
  orders: OrderDTO[];
}

export const CustomerDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<CustomerDetailResponse | null>(null);
  const [tab, setTab] = useState<'all' | 'in_progress' | 'completed'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<CustomerDetailResponse>(`/customers/${id}`);
      setData(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading && !data) return <LoadingState label="Loading customer profile..." variant="cards" />;
  if (!data) return <ErrorBanner error={error} onRetry={loadDetail} />;

  const filteredOrders = data.orders.filter((o) => {
    if (tab === 'in_progress') return o.status !== 'Completed';
    if (tab === 'completed') return o.status === 'Completed';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <Link
          to="/admin/customers"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-bold tracking-tight text-slate-900">
            {data.customer.name}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-4 w-4 shrink-0 text-slate-400" />
              {data.customer.phone}
            </span>
            {data.customer.address && (
              <span className="inline-flex min-w-0 items-center gap-1.5 break-words">
                <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                {data.customer.address}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Customer Stats */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-xs font-medium text-slate-500">Total Orders</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-slate-900">
            {data.stats.totalOrders}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-xs font-medium text-indigo-600">In Progress Orders</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-indigo-700">
            {data.stats.inProgressOrders}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-xs font-medium text-emerald-600">Completed Orders</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-emerald-700">
            {data.stats.completedOrders}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-xs font-medium text-slate-500">Total Pieces Ordered</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-slate-900">
            {data.stats.totalPiecesOrdered}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-card sm:w-fit">
        {[
          { key: 'all', label: `All Orders (${data.orders.length})` },
          { key: 'in_progress', label: `In Progress (${data.stats.inProgressOrders})` },
          { key: 'completed', label: `Completed (${data.stats.completedOrders})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as typeof tab)}
            className={`min-h-[44px] flex-1 rounded-xl px-4 text-sm font-semibold transition sm:flex-initial ${
              tab === t.key ? 'bg-[#172554] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No orders in this category.
        </div>
      ) : (
        <div className="grid gap-3">
          {filteredOrders.map((o) => (
            <Link
              key={o._id}
              to={`/admin/orders/${o._id}`}
              className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition hover:border-indigo-300 hover:shadow-elevated sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900">Lot {o.lotNumber}</span>
                  <span className="text-sm font-semibold text-indigo-600">D No {o.designNumber}</span>
                  <OrderStatusBadge status={o.status} />
                </div>
                <p className="tabular-nums mt-1 text-sm text-slate-600">
                  {o.itemName} · {o.totalPieces} pcs
                </p>
                <p className="tabular-nums mt-1 text-xs text-slate-500">
                  Order Date: {formatDateDisplay(o.orderReceivedDate)} · Delivery:{' '}
                  {formatDateDisplay(o.finalDeliveryDate, 'Pending')}
                </p>
              </div>
              <div className="sm:w-56">
                <ProgressBar percentage={o.progressPercentage} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};
