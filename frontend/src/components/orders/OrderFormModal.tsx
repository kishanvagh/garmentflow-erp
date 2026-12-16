import React, { useEffect, useState } from 'react';
import { Plus, UserPlus, X } from 'lucide-react';
import { CustomerDTO, getLocalTodayISO, OrderDTO, toDateOnlyKey } from '@garment/shared';
import { apiRequest } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ErrorBanner } from '../common/ErrorBanner';
import { DateField } from '../common/DateField';
import { ModalPortal } from '../common/ModalPortal';

interface OrderFormModalProps {
  open: boolean;
  editingOrder?: OrderDTO | null;
  onClose: () => void;
  onSaved: (order: OrderDTO) => void;
}

export const OrderFormModal: React.FC<OrderFormModalProps> = ({
  open,
  editingOrder,
  onClose,
  onSaved,
}) => {
  const { showToast } = useToast();
  const [customers, setCustomers] = useState<CustomerDTO[]>([]);
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('existing');
  const [customerId, setCustomerId] = useState('');
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');

  const [orderReceivedDate, setOrderReceivedDate] = useState(getLocalTodayISO());
  const [lotNumber, setLotNumber] = useState('');
  const [designNumber, setDesignNumber] = useState('');
  const [itemName, setItemName] = useState('');
  const [totalPieces, setTotalPieces] = useState('100');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    void apiRequest<{ customers: CustomerDTO[] }>('/customers')
      .then((res) => {
        setCustomers(res.customers);
        if (!editingOrder && res.customers.length > 0 && !customerId) {
          setCustomerId(res.customers[0]._id);
        }
        if (!editingOrder && res.customers.length === 0) {
          setCustomerMode('new');
        }
      })
      .catch(setError);
  }, [open]);

  useEffect(() => {
    if (editingOrder) {
      setCustomerMode('existing');
      setCustomerId(
        typeof editingOrder.customerId === 'string'
          ? editingOrder.customerId
          : editingOrder.customerId._id
      );
      setOrderReceivedDate(
        toDateOnlyKey(editingOrder.orderReceivedDate) || getLocalTodayISO()
      );
      setLotNumber(editingOrder.lotNumber);
      setDesignNumber(editingOrder.designNumber);
      setItemName(editingOrder.itemName);
      setTotalPieces(String(editingOrder.totalPieces));
      setNotes(editingOrder.notes || '');
    } else {
      setLotNumber('');
      setDesignNumber('');
      setItemName('');
      setTotalPieces('100');
      setNotes('');
      setOrderReceivedDate(getLocalTodayISO());
      setNewCustName('');
      setNewCustPhone('');
      setNewCustAddress('');
    }
  }, [editingOrder, open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (editingOrder) {
        const res = await apiRequest<{ order: OrderDTO }>(`/orders/${editingOrder._id}`, {
          method: 'PUT',
          body: JSON.stringify({
            customerId,
            lotNumber,
            designNumber,
            itemName,
            totalPieces: Number(totalPieces),
            notes,
          }),
        });
        showToast('Order details updated.', 'success');
        onSaved(res.order);
      } else {
        const body =
          customerMode === 'new'
            ? {
                newCustomer: {
                  name: newCustName,
                  phone: newCustPhone,
                  address: newCustAddress,
                },
                orderReceivedDate,
                lotNumber,
                designNumber,
                itemName,
                totalPieces: Number(totalPieces),
                notes,
              }
            : {
                customerId,
                orderReceivedDate,
                lotNumber,
                designNumber,
                itemName,
                totalPieces: Number(totalPieces),
                notes,
              };

        const res = await apiRequest<{ order: OrderDTO }>('/orders', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        showToast(`Order Lot ${res.order.lotNumber} created.`, 'success');
        onSaved(res.order);
      }
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
        <div className="animate-fade-in flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-2xl sm:pb-0">
          <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {editingOrder ? 'Edit Garment Order' : 'New Garment Order (Stage 1)'}
              </h2>
              <p className="text-xs text-slate-500">
                Customer details, lot &amp; design identifiers, and total pieces
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
              <ErrorBanner error={error} />

              {!editingOrder && (
                <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setCustomerMode('existing')}
                    className={`min-h-[40px] flex-1 rounded-lg px-3 text-sm font-semibold transition ${
                      customerMode === 'existing'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Existing Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerMode('new')}
                    className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition ${
                      customerMode === 'new'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    <UserPlus className="h-4 w-4" />
                    Add New Customer
                  </button>
                </div>
              )}

              {customerMode === 'existing' ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Customer / Party Name <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                  >
                    <option value="">Select customer...</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} ({c.phone})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid gap-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Customer Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      type="text"
                      value={newCustName}
                      onChange={(e) => setNewCustName(e.target.value)}
                      placeholder="e.g. Shah Fabrics"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Phone Number <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      type="tel"
                      value={newCustPhone}
                      onChange={(e) => setNewCustPhone(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Address
                    </label>
                    <input
                      type="text"
                      value={newCustAddress}
                      onChange={(e) => setNewCustAddress(e.target.value)}
                      placeholder="Market / City"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                {!editingOrder && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Order Received Date (DD/MM/YYYY) <span className="text-red-500">*</span>
                    </label>
                    <DateField
                      required
                      value={orderReceivedDate}
                      onChange={setOrderReceivedDate}
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Lot Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    value={lotNumber}
                    onChange={(e) => setLotNumber(e.target.value)}
                    placeholder="e.g. LOT-204"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-indigo-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Design Number (D No) <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    value={designNumber}
                    onChange={(e) => setDesignNumber(e.target.value)}
                    placeholder="e.g. D-512"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-indigo-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Total Pieces <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    min={1}
                    type="number"
                    value={totalPieces}
                    onChange={(e) => setTotalPieces(e.target.value)}
                    className="tabular-nums min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-indigo-600 focus:outline-none"
                  />
                </div>

                <div className={!editingOrder ? 'sm:col-span-2' : ''}>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Item Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="e.g. Embroidered Kurti / Lehenga"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Production Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional embroidery or stitching instructions..."
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5 sm:flex-row sm:justify-end sm:px-6 sm:pb-3.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {submitting
                  ? 'Saving...'
                  : editingOrder
                  ? 'Update Order'
                  : 'Create Order'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
};
