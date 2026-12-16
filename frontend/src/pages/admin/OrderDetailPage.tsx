import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Edit2,
  History,
  MapPin,
  Phone,
  RotateCcw,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  CustomerDTO,
  formatDateDisplay,
  formatDateTimeDisplay,
  getLocalTodayISO,
  OrderDTO,
  OrderStageActorKey,
  OrderStagesDates,
  toDateOnlyKey,
  WORKFLOW_STAGES,
} from '@garment/shared';
import { apiRequest } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { ProgressBar } from '../../components/common/ProgressBar';
import { OrderStatusBadge, StageBadge } from '../../components/common/StatusBadge';
import { getOrderStepStates, OrderStepper } from '../../components/orders/OrderStepper';
import { ClothOrdersSection } from '../../components/orders/ClothOrdersSection';
import { OrderFormModal } from '../../components/orders/OrderFormModal';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { DateField } from '../../components/common/DateField';
import { ModalPortal } from '../../components/common/ModalPortal';

interface StageDateFieldConfig {
  stepNumber: number;
  label: string;
  field: keyof OrderStagesDates;
  helper?: string;
}

const STEP_TO_DATE_CONFIG: Record<number, StageDateFieldConfig> = {
  1: {
    stepNumber: 1,
    label: 'Order Received Date',
    field: 'orderReceivedDate',
  },
  3: {
    stepNumber: 3,
    label: 'Cloth Received Completion Date',
    field: 'clothReceivedDate',
    helper: 'All cloth entries in Stage 2 must be received to complete Stage 3.',
  },
  4: {
    stepNumber: 4,
    label: 'Put on Machine (Start Date)',
    field: 'machineStartDate',
  },
  5: {
    stepNumber: 5,
    label: 'Machine Work Done (Completion Date)',
    field: 'machineCompletionDate',
  },
  6: {
    stepNumber: 6,
    label: 'Alter & Thread Cutting (Completion Date)',
    field: 'alterCompletionDate',
  },
  7: {
    stepNumber: 7,
    label: 'Sent to Stitching Unit (Date Sent)',
    field: 'sentToStitchingDate',
  },
  8: {
    stepNumber: 8,
    label: 'Received from Stitching Unit (Date Received)',
    field: 'receivedFromStitchingDate',
  },
  9: {
    stepNumber: 9,
    label: 'Delivered to Customer (Final Delivery Date)',
    field: 'finalDeliveryDate',
    helper: 'Saving this date automatically marks the order as Completed (100%).',
  },
};

export const OrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [order, setOrder] = useState<OrderDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [modalError, setModalError] = useState<unknown>(null);

  // Active stage modal (only opened when user clicks Current Stage or a stage in Production Timeline)
  const [activeStageModal, setActiveStageModal] = useState<number | null>(null);
  const [stageDateValue, setStageDateValue] = useState('');
  const [readyDateValue, setReadyDateValue] = useState('');
  const [stitchingUnitName, setStitchingUnitName] = useState('');

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [clearConfirm, setClearConfirm] = useState<{
    open: boolean;
    field: keyof OrderStagesDates | null;
    label: string;
  }>({ open: false, field: null, label: '' });

  const loadOrder = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ order: OrderDTO }>(`/orders/${id}`);
      setOrder(res.order);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  const openStageModal = (stepNumber: number, targetOrder: OrderDTO) => {
    setModalError(null);
    const cfg = STEP_TO_DATE_CONFIG[stepNumber];
    if (cfg) {
      const existingRaw = (targetOrder as unknown as Record<string, string | null | undefined>)[
        cfg.field
      ];
      const existingKey = toDateOnlyKey(existingRaw);
      // Automatically capture today's date when opening an uncompleted stage
      setStageDateValue(existingKey || getLocalTodayISO());
    }
    if (stepNumber === 7) {
      setStitchingUnitName(targetOrder.stitchingUnitName || '');
    }
    if (stepNumber === 8) {
      setReadyDateValue(toDateOnlyKey(targetOrder.readyForDeliveryDate) || '');
    }
    setActiveStageModal(stepNumber);
  };

  const handleSaveSingleStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !activeStageModal) return;
    const cfg = STEP_TO_DATE_CONFIG[activeStageModal];
    if (!cfg) return;

    setSaving(true);
    setModalError(null);
    try {
      const payload: Record<string, unknown> = {
        [cfg.field]: stageDateValue || null,
      };
      if (activeStageModal === 7) {
        payload.stitchingUnitName = stitchingUnitName;
      }
      if (activeStageModal === 8 && readyDateValue) {
        payload.readyForDeliveryDate = readyDateValue;
      }

      const res = await apiRequest<{ order: OrderDTO }>(`/orders/${order._id}/stages`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setOrder(res.order);
      setActiveStageModal(null);
      showToast(`Stage ${activeStageModal} saved · ${res.order.currentStage}`, 'success');
    } catch (err) {
      setModalError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmClearDate = async () => {
    if (!order || !clearConfirm.field) return;
    setSaving(true);
    setModalError(null);
    try {
      const res = await apiRequest<{ order: OrderDTO }>(`/orders/${order._id}/stages`, {
        method: 'PATCH',
        body: JSON.stringify({
          [clearConfirm.field]: null,
          cascadeClear: true,
        }),
      });
      setOrder(res.order);
      setClearConfirm({ open: false, field: null, label: '' });
      setActiveStageModal(null);
      showToast('Stage date cleared.', 'info');
    } catch (err) {
      setModalError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOrder = async () => {
    if (!order) return;
    setSaving(true);
    try {
      await apiRequest(`/orders/${order._id}`, { method: 'DELETE' });
      showToast('Order deleted.', 'info');
      navigate('/admin/orders', { replace: true });
    } catch (err) {
      setError(err);
      setDeleteConfirmOpen(false);
    } finally {
      setSaving(false);
    }
  };

  if (loading && !order) return <LoadingState label="Loading production history..." variant="cards" />;
  if (!order) {
    return (
      <div className="space-y-4">
        <ErrorBanner error={error} onRetry={loadOrder} />
        <Link
          to="/admin/orders"
          className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Orders
        </Link>
      </div>
    );
  }

  const populatedCustomer =
    typeof order.customerId === 'object' ? (order.customerId as CustomerDTO) : null;
  const customerProfileId =
    typeof order.customerId === 'string' ? order.customerId : order.customerId._id;

  const { firstPendingStep } = getOrderStepStates(order);
  const currentStageMeta = firstPendingStep
    ? WORKFLOW_STAGES.find((s) => s.stepNumber === firstPendingStep)
    : null;

  type HistoryMilestone = {
    key: OrderStageActorKey;
    label: string;
    date: string | null | undefined;
    valueText?: string;
  };
  const allMilestones: HistoryMilestone[] = [
    { key: 'orderReceived', label: 'Order Received', date: order.orderReceivedDate },
    ...((order.clothSummary?.totalEntries ?? 0) > 0
      ? [
          {
            key: 'clothOrdered' as const,
            label: 'Cloth Ordered',
            date: order.clothOrders?.[0]?.clothOrderDate || order.updatedAt,
            valueText: `${order.clothSummary?.totalEntries} cloth(s)`,
          },
        ]
      : []),
    { key: 'clothReceived', label: 'Cloth Received', date: order.clothReceivedDate },
    { key: 'machineStart', label: 'Put on Machine', date: order.machineStartDate },
    { key: 'machineCompletion', label: 'Machine Work Done', date: order.machineCompletionDate },
    { key: 'alterCompletion', label: 'Alter & Thread Cutting', date: order.alterCompletionDate },
    {
      key: 'sentToStitching',
      label: order.stitchingUnitName
        ? `Sent to Stitching (${order.stitchingUnitName})`
        : 'Sent to Stitching Unit',
      date: order.sentToStitchingDate,
    },
    { key: 'receivedFromStitching', label: 'Received from Stitching', date: order.receivedFromStitchingDate },
    { key: 'readyForDelivery', label: 'Ready for Delivery', date: order.readyForDeliveryDate },
    { key: 'finalDelivery', label: 'Delivered to Customer', date: order.finalDeliveryDate },
  ];
  const historyMilestones = allMilestones.filter((m) => Boolean(m.date));

  const activeStageMeta = activeStageModal
    ? WORKFLOW_STAGES.find((s) => s.stepNumber === activeStageModal)
    : null;
  const activeStageActor = activeStageMeta ? order.stageActors?.[activeStageMeta.key] : undefined;
  const activeDateCfg = activeStageModal ? STEP_TO_DATE_CONFIG[activeStageModal] : null;
  const activeSavedDateKey = activeDateCfg
    ? toDateOnlyKey(
        (order as unknown as Record<string, string | null | undefined>)[activeDateCfg.field]
      )
    : null;
  const allClothReceived =
    (order.clothSummary?.totalEntries ?? 0) > 0 && Boolean(order.clothSummary?.allReceived);

  return (
    <div className="space-y-5">
      {/* Order Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/orders"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-card transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                Lot {order.lotNumber} · {order.itemName}
              </h1>
              <OrderStatusBadge status={order.status} />
            </div>
            <p className="tabular-nums text-sm text-slate-500">
              Design No: <span className="font-semibold text-slate-800">{order.designNumber}</span>{' '}
              · {order.totalPieces} pieces
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setEditModalOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-card hover:bg-slate-50"
          >
            <Edit2 className="h-4 w-4" />
            Edit Details
          </button>
          <button
            type="button"
            onClick={() => setDeleteConfirmOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-700 hover:bg-red-100"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
        </div>
      </div>

      {/* Overview & Customer Details Grid */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Customer Details
            </span>
            <Link
              to={`/admin/customers/${customerProfileId}`}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              View Profile →
            </Link>
          </div>
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <User className="h-5 w-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="truncate text-base font-bold text-slate-900">{order.customerName}</p>
              {populatedCustomer?.phone && (
                <p className="flex items-center gap-1.5 text-xs text-slate-600">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  {populatedCustomer.phone}
                </p>
              )}
              {populatedCustomer?.address && (
                <p className="flex items-start gap-1.5 text-xs text-slate-500">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>{populatedCustomer.address}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5 lg:col-span-2">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Current Stage
              </p>
              <div className="mt-1.5">
                <StageBadge stage={order.currentStage} />
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Order Received
              </p>
              <p className="tabular-nums mt-1 text-sm font-bold text-slate-900">
                {formatDateDisplay(order.orderReceivedDate)}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Last Updated
              </p>
              <p className="tabular-nums mt-1 text-sm font-bold text-slate-900">
                {formatDateDisplay(order.updatedAt)}
              </p>
            </div>
          </div>
          <div className="mt-4 border-t border-slate-100 pt-3.5">
            <ProgressBar percentage={order.progressPercentage} heightClass="h-2.5" />
          </div>
        </div>
      </div>

      <ErrorBanner error={error} />

      {/* Current Active Stage Quick Action Card (No Stacked Forms!) */}
      {currentStageMeta ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <span className="inline-flex items-center rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
              Current Stage · Step {currentStageMeta.stepNumber} of 9
            </span>
            <h2 className="mt-1.5 text-lg font-bold text-slate-900">{currentStageMeta.title}</h2>
            <p className="text-xs text-slate-600">
              {currentStageMeta.stepNumber === 2
                ? 'Add cloth order entries and mark cloths as received.'
                : currentStageMeta.stepNumber === 3 && !allClothReceived
                ? `Cloth progress: ${order.clothSummary?.receivedEntries ?? 0} of ${
                    order.clothSummary?.totalEntries ?? 0
                  } cloths received. Mark remaining cloths received.`
                : 'Tap to record completion date and unlock the next production stage.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => openStageModal(currentStageMeta.stepNumber, order)}
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            Update Stage {currentStageMeta.stepNumber}
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#16A34A] text-white">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-emerald-900">
                All 9 Production Stages Completed
              </h2>
              <p className="tabular-nums text-xs text-emerald-700">
                Delivered on {formatDateDisplay(order.finalDeliveryDate)}. Tap any stage below to
                edit dates.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Production Timeline (Click any unlocked stage to open its action modal) */}
      <OrderStepper
        order={order}
        selectedStep={activeStageModal}
        onSelectStep={(step) => openStageModal(step, order)}
      />

      {/* Production History Log */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <div className="rounded-lg bg-slate-100 p-1.5 text-slate-700">
            <History className="h-4 w-4" />
          </div>
          <h3 className="text-base font-bold text-slate-900">Production History</h3>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {historyMilestones.map((m) => {
            const actor = order.stageActors?.[m.key];
            return (
              <div
                key={m.key}
                className="flex flex-col justify-between gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">{m.label}</span>
                  <span className="tabular-nums text-xs font-bold text-emerald-700">
                    {m.valueText || formatDateDisplay(m.date)}
                  </span>
                </div>
                {actor && (
                  <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 truncate font-medium text-slate-700">
                      <User className="h-3 w-3 shrink-0 text-indigo-600" />
                      <span className="truncate">
                        {actor.adminName} (@{actor.adminUsername})
                      </span>
                    </span>
                    <span className="tabular-nums shrink-0 text-[10px]">
                      {formatDateTimeDisplay(actor.updatedAt)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {order.notes && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <strong className="text-slate-800">Notes:</strong> {order.notes}
          </div>
        )}
      </div>

      {/* Focused Stage Action Modal */}
      {activeStageModal !== null && activeStageMeta && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="animate-fade-in flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-2xl sm:pb-0">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                    Stage {activeStageMeta.stepNumber} of 9
                  </span>
                  <h2 className="text-lg font-bold text-slate-900">{activeStageMeta.title}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveStageModal(null)}
                  aria-label="Close stage modal"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
                <ErrorBanner error={modalError} />

                {activeStageActor && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <User className="h-3.5 w-3.5 text-emerald-700" />
                      Completed by {activeStageActor.adminName} (@{activeStageActor.adminUsername})
                    </span>
                    <span className="tabular-nums text-[11px] text-emerald-700">
                      {formatDateTimeDisplay(activeStageActor.updatedAt)}
                    </span>
                  </div>
                )}

                {/* Stage 2 OR Stage 3 (when cloths are not yet all received) shows Cloth Orders manager */}
                {(activeStageModal === 2 ||
                  (activeStageModal === 3 && !allClothReceived)) && (
                  <ClothOrdersSection
                    order={order}
                    onUpdated={(updated) => {
                      setOrder(updated);
                    }}
                  />
                )}

                {/* Stage 1, Stage 3 (when cloths received), and Stages 4..9 date action */}
                {activeDateCfg &&
                  (activeStageModal !== 3 || allClothReceived) && (
                    <form id="single-stage-form" onSubmit={handleSaveSingleStage} className="space-y-4">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                          {activeDateCfg.label} (DD/MM/YYYY){' '}
                          <span className="text-red-500">*</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <DateField
                            required
                            value={stageDateValue}
                            onChange={setStageDateValue}
                            className="flex-1"
                          />
                          {activeSavedDateKey && activeStageModal !== 1 && (
                            <button
                              type="button"
                              title="Clear stage date"
                              onClick={() =>
                                setClearConfirm({
                                  open: true,
                                  field: activeDateCfg.field,
                                  label: activeDateCfg.label,
                                })
                              }
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-red-300 hover:text-red-600"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                        {activeDateCfg.helper && (
                          <p className="mt-1.5 text-xs text-slate-500">{activeDateCfg.helper}</p>
                        )}
                      </div>

                      {activeStageModal === 7 && (
                        <div>
                          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                            Stitching Unit Name (Optional)
                          </label>
                          <input
                            type="text"
                            value={stitchingUnitName}
                            onChange={(e) => setStitchingUnitName(e.target.value)}
                            placeholder="e.g. Kiran Stitching Unit"
                            className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-indigo-600 focus:outline-none"
                          />
                        </div>
                      )}

                      {activeStageModal === 8 && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                            Optional: Ready for Delivery Date (DD/MM/YYYY)
                          </label>
                          <DateField
                            value={readyDateValue}
                            onChange={setReadyDateValue}
                            autoCaptureToday={false}
                          />
                          <p className="mt-1 text-[11px] text-slate-500">
                            Leave blank if not yet packed for delivery.
                          </p>
                        </div>
                      )}
                    </form>
                  )}
              </div>

              <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5 sm:flex-row sm:justify-end sm:px-6 sm:pb-3.5">
                <button
                  type="button"
                  onClick={() => setActiveStageModal(null)}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Close
                </button>
                {activeDateCfg && (activeStageModal !== 3 || allClothReceived) && (
                  <button
                    type="submit"
                    form="single-stage-form"
                    disabled={saving || !stageDateValue}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {saving
                      ? 'Saving...'
                      : activeSavedDateKey
                      ? 'Update Stage Date'
                      : `Complete Stage ${activeStageModal}`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <OrderFormModal
        open={editModalOpen}
        editingOrder={order}
        onClose={() => setEditModalOpen(false)}
        onSaved={(updated) => {
          setOrder(updated);
        }}
      />

      <ConfirmModal
        open={clearConfirm.open}
        title="Clear Stage Date?"
        message={`Clearing "${clearConfirm.label}" will also clear any later stages so the production sequence stays valid. Continue?`}
        confirmLabel="Clear Date"
        destructive
        loading={saving}
        onConfirm={() => void handleConfirmClearDate()}
        onCancel={() => setClearConfirm({ open: false, field: null, label: '' })}
      />

      <ConfirmModal
        open={deleteConfirmOpen}
        title="Delete Order?"
        message={`Delete order for ${order.customerName} (Lot ${order.lotNumber}) and all its cloth records? This cannot be undone.`}
        confirmLabel="Delete Order"
        destructive
        loading={saving}
        onConfirm={() => void handleDeleteOrder()}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
};
