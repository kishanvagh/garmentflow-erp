import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit2, MapPin, Phone, Plus, Search, Users, X } from 'lucide-react';
import { CustomerDTO } from '@garment/shared';
import { apiRequest } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { ModalPortal } from '../../components/common/ModalPortal';

interface CustomerWithStats extends CustomerDTO {
  stats: {
    totalOrders: number;
    completedOrders: number;
    inProgressOrders: number;
    totalPieces: number;
  };
}

export const CustomersPage: React.FC = () => {
  const { showToast } = useToast();
  const [customers, setCustomers] = useState<CustomerWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerWithStats | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await apiRequest<{ customers: CustomerWithStats[] }>(`/customers${qs}`);
      setCustomers(res.customers);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(() => void loadCustomers(), 200);
    return () => clearTimeout(t);
  }, [loadCustomers]);

  const openModal = (customer?: CustomerWithStats) => {
    setFormError(null);
    if (customer) {
      setEditing(customer);
      setName(customer.name);
      setPhone(customer.phone);
      setAddress(customer.address);
    } else {
      setEditing(null);
      setName('');
      setPhone('');
      setAddress('');
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await apiRequest(`/customers/${editing._id}`, {
          method: 'PUT',
          body: JSON.stringify({ name, phone, address }),
        });
        showToast('Customer profile updated.', 'success');
      } else {
        await apiRequest('/customers', {
          method: 'POST',
          body: JSON.stringify({ name, phone, address }),
        });
        showToast('New customer added.', 'success');
      }
      setModalOpen(false);
      await loadCustomers();
    } catch (err) {
      setFormError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Customer Management</h1>
          <p className="text-sm text-slate-500">
            Manage party profiles, contact numbers, and full order histories
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Add Customer
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer name, phone, or address..."
            className="min-h-[44px] w-full rounded-xl border border-slate-200 pl-10 pr-3 text-sm focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
          />
        </div>
      </div>

      <ErrorBanner error={error} onRetry={loadCustomers} />

      {loading && customers.length === 0 ? (
        <LoadingState label="Loading customers..." variant="cards" />
      ) : customers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-card">
          <Users className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-base font-semibold text-slate-800">No customers found</p>
          <p className="mt-1 text-sm text-slate-500">Add a customer to begin creating orders.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {customers.map((c) => (
            <div
              key={c._id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-elevated"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <Link
                    to={`/admin/customers/${c._id}`}
                    className="text-lg font-bold text-slate-900 hover:text-indigo-600"
                  >
                    {c.name}
                  </Link>
                  <button
                    type="button"
                    onClick={() => openModal(c)}
                    aria-label={`Edit ${c.name}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-2.5 space-y-1.5 text-sm text-slate-600">
                  <p className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-slate-400" />
                    {c.phone}
                  </p>
                  {c.address && (
                    <p className="flex items-start gap-2">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      <span className="text-xs leading-relaxed text-slate-500">{c.address}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3.5">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 p-2">
                    <p className="tabular-nums text-base font-bold text-slate-900">
                      {c.stats.totalOrders}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500">Orders</p>
                  </div>
                  <div className="rounded-xl bg-indigo-50 p-2">
                    <p className="tabular-nums text-base font-bold text-indigo-700">
                      {c.stats.inProgressOrders}
                    </p>
                    <p className="text-[11px] font-medium text-indigo-600">Active</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-2">
                    <p className="tabular-nums text-base font-bold text-emerald-700">
                      {c.stats.completedOrders}
                    </p>
                    <p className="text-[11px] font-medium text-emerald-600">Done</p>
                  </div>
                </div>
                <Link
                  to={`/admin/customers/${c._id}`}
                  className="mt-3 flex min-h-[40px] w-full items-center justify-center rounded-xl bg-slate-100 text-xs font-bold text-slate-800 transition hover:bg-[#172554] hover:text-white"
                >
                  View Order History →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="animate-fade-in max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-6">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900">
                  {editing ? 'Edit Customer' : 'Add Customer'}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ErrorBanner error={formError} className="mb-4" />
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Customer Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Phone Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Address
                  </label>
                  <textarea
                    rows={2}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[44px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    {saving ? 'Saving...' : editing ? 'Update' : 'Add Customer'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
