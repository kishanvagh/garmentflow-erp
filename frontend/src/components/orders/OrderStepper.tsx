import React from 'react';
import {
  Check,
  ChevronRight,
  ClipboardCheck,
  Cog,
  Layers,
  Lock,
  PackageCheck,
  Scissors,
  Send,
  Truck,
  Wrench,
} from 'lucide-react';
import { formatDateDisplay, OrderDTO, WORKFLOW_STAGES } from '@garment/shared';

interface OrderStepperProps {
  order: OrderDTO;
  selectedStep?: number | null;
  onSelectStep?: (stepNumber: number) => void;
}

const STEP_ICONS = [
  ClipboardCheck,
  Layers,
  PackageCheck,
  Cog,
  Wrench,
  Scissors,
  Send,
  PackageCheck,
  Truck,
];

export function getOrderStepStates(order: OrderDTO) {
  const clothTotal = order.clothSummary?.totalEntries ?? order.clothOrders?.length ?? 0;
  const clothAllDone = order.clothSummary?.allReceived ?? false;

  const map: Record<number, { done: boolean; subtitle: string | null }> = {
    1: {
      done: Boolean(order.orderReceivedDate),
      subtitle: formatDateDisplay(order.orderReceivedDate, ''),
    },
    2: {
      done: clothTotal > 0,
      subtitle: clothTotal > 0 ? `${clothTotal} cloth(s)` : null,
    },
    3: {
      done: Boolean(order.clothReceivedDate) && (clothTotal === 0 || clothAllDone),
      subtitle: order.clothReceivedDate
        ? formatDateDisplay(order.clothReceivedDate, '')
        : clothTotal > 0
        ? `${order.clothSummary?.receivedEntries ?? 0}/${clothTotal} received`
        : null,
    },
    4: {
      done: Boolean(order.machineStartDate),
      subtitle: order.machineStartDate ? formatDateDisplay(order.machineStartDate, '') : null,
    },
    5: {
      done: Boolean(order.machineCompletionDate),
      subtitle: order.machineCompletionDate
        ? formatDateDisplay(order.machineCompletionDate, '')
        : null,
    },
    6: {
      done: Boolean(order.alterCompletionDate),
      subtitle: order.alterCompletionDate
        ? formatDateDisplay(order.alterCompletionDate, '')
        : null,
    },
    7: {
      done: Boolean(order.sentToStitchingDate),
      subtitle: order.sentToStitchingDate
        ? formatDateDisplay(order.sentToStitchingDate, '')
        : null,
    },
    8: {
      done: Boolean(order.receivedFromStitchingDate),
      subtitle: order.receivedFromStitchingDate
        ? formatDateDisplay(order.receivedFromStitchingDate, '')
        : null,
    },
    9: {
      done: Boolean(order.finalDeliveryDate),
      subtitle: order.finalDeliveryDate ? formatDateDisplay(order.finalDeliveryDate, '') : null,
    },
  };

  const firstPendingStep =
    WORKFLOW_STAGES.find((s) => !(map[s.stepNumber]?.done))?.stepNumber ?? null;

  return { map, firstPendingStep };
}

export const OrderStepper: React.FC<OrderStepperProps> = ({
  order,
  selectedStep,
  onSelectStep,
}) => {
  const { map, firstPendingStep } = getOrderStepStates(order);

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700">
            Production Timeline
          </h3>
          <p className="text-xs leading-relaxed text-slate-500">
            Tap any completed or current stage to take action · Locked stages unlock sequentially
          </p>
        </div>
        <span className="tabular-nums shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
          {order.progressPercentage}% Complete
        </span>
      </div>

      {/* Tablet 3x3 Grid & Desktop 9-Stage Grid */}
      <div className="hidden pb-1 md:block">
        <div className="relative grid grid-cols-3 gap-2.5 xl:grid-cols-9 xl:gap-2">
          {WORKFLOW_STAGES.map((stage, idx) => {
            const Icon = STEP_ICONS[idx] || ClipboardCheck;
            const info = map[stage.stepNumber] || { done: false, subtitle: null };
            const actor = order.stageActors?.[stage.key];
            const isCurrent = firstPendingStep === stage.stepNumber;
            const isUnlocked = info.done || isCurrent;
            const isSelected = selectedStep === stage.stepNumber;

            const cardClass = !isUnlocked
              ? 'cursor-not-allowed border-slate-200 bg-slate-50/60 opacity-60'
              : info.done
              ? `border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 ${
                  isSelected ? 'ring-2 ring-emerald-500' : ''
                }`
              : `border-blue-400 bg-blue-50/70 hover:bg-blue-50 ${
                  isSelected ? 'ring-2 ring-indigo-600' : 'ring-1 ring-blue-500/20'
                }`;

            const badgeClass = info.done
              ? 'bg-[#16A34A] text-white'
              : isCurrent
              ? 'bg-blue-600 text-white'
              : 'bg-slate-200 text-slate-500';

            const statusLabel = info.done
              ? info.subtitle || 'Done'
              : isCurrent
              ? info.subtitle || 'Tap to Complete'
              : 'Locked';

            return (
              <button
                key={stage.key}
                type="button"
                disabled={!isUnlocked}
                onClick={() => isUnlocked && onSelectStep?.(stage.stepNumber)}
                className={`flex min-w-0 w-full flex-col items-center rounded-xl border p-2.5 text-center transition ${cardClass}`}
              >
                <div
                  className={`mb-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full shadow-xs ${badgeClass}`}
                >
                  {info.done ? (
                    <Check className="h-4 w-4" />
                  ) : isCurrent ? (
                    <Icon className="h-4 w-4" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                </div>
                <span className="w-full break-words text-[11px] font-bold leading-snug text-slate-900">
                  {stage.stepNumber}. {stage.shortLabel}
                </span>
                <span
                  className={`tabular-nums mt-1.5 w-full truncate text-[10px] font-semibold ${
                    info.done
                      ? 'text-emerald-700'
                      : isCurrent
                      ? 'text-blue-700'
                      : 'text-slate-400'
                  }`}
                >
                  {statusLabel}
                </span>
                {info.done && actor && (
                  <span
                    title={`Completed by ${actor.adminName} (@${actor.adminUsername})`}
                    className="mt-1.5 block w-full max-w-full truncate rounded-md border border-emerald-200 bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800"
                  >
                    By {actor.adminName}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile Compact Vertical Timeline */}
      <div className="space-y-2 md:hidden">
        {WORKFLOW_STAGES.map((stage, idx) => {
          const Icon = STEP_ICONS[idx] || ClipboardCheck;
          const info = map[stage.stepNumber] || { done: false, subtitle: null };
          const actor = order.stageActors?.[stage.key];
          const isCurrent = firstPendingStep === stage.stepNumber;
          const isUnlocked = info.done || isCurrent;

          return (
            <button
              key={stage.key}
              type="button"
              disabled={!isUnlocked}
              onClick={() => isUnlocked && onSelectStep?.(stage.stepNumber)}
              className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${
                !isUnlocked
                  ? 'cursor-not-allowed border-slate-200 bg-slate-50/50 opacity-55'
                  : info.done
                  ? 'border-emerald-200 bg-emerald-50/50 active:scale-[0.99]'
                  : 'border-blue-300 bg-blue-50/80 ring-1 ring-blue-500/20 active:scale-[0.99]'
              }`}
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  info.done
                    ? 'bg-[#16A34A] text-white'
                    : isCurrent
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-200 text-slate-500'
                }`}
              >
                {info.done ? (
                  <Check className="h-4 w-4" />
                ) : isCurrent ? (
                  <Icon className="h-4 w-4" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {stage.stepNumber}. {stage.title}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <p
                    className={`tabular-nums text-xs font-medium ${
                      info.done
                        ? 'text-emerald-700'
                        : isCurrent
                        ? 'text-blue-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {info.done
                      ? `Completed: ${info.subtitle || 'Done'}`
                      : isCurrent
                      ? info.subtitle
                        ? `Current Stage · ${info.subtitle}`
                        : 'Current Stage · Tap to take action'
                      : 'Locked'}
                  </p>
                  {info.done && actor && (
                    <span className="inline-flex max-w-full truncate rounded-md border border-emerald-200 bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                      By {actor.adminName}
                    </span>
                  )}
                </div>
              </div>
              {isUnlocked && (
                <ChevronRight
                  className={`h-4 w-4 shrink-0 ${
                    info.done ? 'text-emerald-600' : 'text-blue-600'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
