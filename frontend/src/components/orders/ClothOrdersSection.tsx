import React, { useState } from 'react';
import { CheckCircle2, Layers, Plus, Trash2 } from 'lucide-react';
import { formatDateDisplay, getLocalTodayISO, OrderDTO, toDateOnlyKey } from '@garment/shared';
import { apiRequest } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ErrorBanner } from '../common/ErrorBanner';
import { DateField } from '../common/DateField';

interface ClothOrdersSectionProps {
  order: OrderDTO;
  onUpdated: (order: OrderDTO) => void;
}

export const ClothOrdersSection: React.FC<ClothOrdersSectionProps> = ({ order, onUpdated }) => {
  const { showToast } = useToast();
  const [showAddForm, setShowAddForm] = useState(false);
  const [clothOrderDate, setClothOrderDate] = useState(() => {
    const today = getLocalTodayISO();
    const rec = toDateOnlyKey(order.orderReceivedDate) || today;
    return today >= rec ? today : rec;
  });
  const [supplierName, setSupplierName] = useState('');
  const [color, setColor] = useState('');
  const [meters, setMeters] = useState('');
  const [receiveDates, setReceiveDates] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const cloths = order.clothOrders || [];
  const totalMeters = order.clothSummary?.totalMeters ?? cloths.reduce((s, c) => s + c.meters, 0);
  const receivedCount =
    order.clothSummary?.receivedEntries ?? cloths.filter((c) => c.isReceived).length;

  const handleAddCloth = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('add');
    setError(null);
    try {
      const res = await apiRequest<{ order: OrderDTO }>(`/orders/${order._id}/cloth`, {
        method: 'POST',
        body: JSON.stringify({
          clothOrderDate,
          supplierName,
          color,
          meters: Number(meters),
        }),
      });
      onUpdated(res.order);
      showToast('Cloth entry added.', 'success');
      setSupplierName('');
      setColor('');
      setMeters('');
      setShowAddForm(false);
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkReceived = async (clothId: string) => {
    setBusyId(clothId);
    setError(null);
    try {
      const selectedDate = receiveDates[clothId] || getLocalTodayISO();
      const res = await apiRequest<{ order: OrderDTO }>(
        `/orders/${order._id}/cloth/${clothId}/receive`,
        {
          method: 'PATCH',
          body: JSON.stringify({ clothReceivedDate: selectedDate }),
        }
      );
      onUpdated(res.order);
      showToast('Cloth marked as received.', 'success');
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCloth = async (clothId: string) => {
    setBusyId(clothId);
    setError(null);
    try {
      const res = await apiRequest<{ order: OrderDTO }>(`/orders/${order._id}/cloth/${clothId}`, {
        method: 'DELETE',
      });
      onUpdated(res.order);
      showToast('Cloth entry removed.', 'info');
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-indigo-50 p-1.5 text-indigo-600">
              <Layers className="h-4 w-4" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Stage 2 &amp; 3: Cloth Orders &amp; Receiving
            </h3>
          </div>
          <p className="tabular-nums mt-1 text-sm text-slate-500">
            {cloths.length === 0
              ? 'No cloth orders added yet.'
              : `${receivedCount} of ${cloths.length} cloths received · Total ${totalMeters} meters ordered`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#172554] px-4 text-sm font-semibold text-white transition hover:bg-indigo-600"
        >
          <Plus className="h-4 w-4" />
          Add Cloth Entry
        </button>
      </div>

      {cloths.length > 0 && receivedCount < cloths.length && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-800">
          Waiting for remaining cloth ({receivedCount} of {cloths.length} cloths received).
        </div>
      )}

      {cloths.length > 0 && receivedCount === cloths.length && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
          All {cloths.length} cloth entries received ({totalMeters} meters total).
        </div>
      )}

      <ErrorBanner error={error} className="mb-4" />

      {showAddForm && (
        <form
          onSubmit={handleAddCloth}
          className="mb-5 grid gap-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Cloth Order Date <span className="text-red-500">*</span>
            </label>
            <DateField required value={clothOrderDate} onChange={setClothOrderDate} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Supplier / Buyer Name <span className="text-red-500">*</span>
            </label>
            <input
              required
              type="text"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              placeholder="e.g. Arvind Mills"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Color <span className="text-red-500">*</span>
            </label>
            <input
              required
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="e.g. Navy Blue"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Meters <span className="text-red-500">*</span>
            </label>
            <input
              required
              type="number"
              step="0.1"
              min="0.1"
              value={meters}
              onChange={(e) => setMeters(e.target.value)}
              placeholder="e.g. 250"
              className="tabular-nums min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-4">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId === 'add'}
              className="min-h-[40px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              {busyId === 'add' ? 'Adding...' : 'Save Cloth Entry'}
            </button>
          </div>
        </form>
      )}

      {cloths.length > 0 && (
        <div className="space-y-3">
          {cloths.map((c) => (
            <div
              key={c._id}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{c.supplierName}</span>
                  <span className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold text-slate-700">
                    {c.color}
                  </span>
                  <span className="tabular-nums rounded-lg bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                    {c.meters} m
                  </span>
                </div>
                <p className="tabular-nums text-xs text-slate-500">
                  Ordered: {formatDateDisplay(c.clothOrderDate)}
                  {c.clothReceivedDate
                    ? ` · Received: ${formatDateDisplay(c.clothReceivedDate)}`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {c.isReceived ? (
                  <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-100 px-3 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    Received
                  </span>
                ) : (
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                    <DateField
                      value={receiveDates[c._id] || getLocalTodayISO()}
                      onChange={(iso) =>
                        setReceiveDates((prev) => ({ ...prev, [c._id]: iso }))
                      }
                      className="w-full sm:w-40"
                    />
                    <button
                      type="button"
                      disabled={busyId === c._id}
                      onClick={() => handleMarkReceived(c._id)}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 sm:w-auto"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {busyId === c._id ? 'Saving...' : 'Mark as Received'}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={busyId === c._id}
                  onClick={() => handleDeleteCloth(c._id)}
                  title="Remove cloth entry"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
