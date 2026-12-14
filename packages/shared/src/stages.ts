import { ClothOrderDTO, OrderStagesDates, OrderStatus, ProductionStageName } from './types';

export const PRODUCTION_STAGES_ORDER: ProductionStageName[] = [
  'Waiting for Cloth',
  'Cloth Received',
  'On Machine',
  'Machine Work Completed',
  'Alter & Thread Cutting',
  'Sent to Stitching',
  'Received from Stitching',
  'Ready for Delivery',
  'Completed',
];

export interface WorkflowStageDefinition {
  stepNumber: number;
  key:
    | 'orderReceived'
    | 'clothOrdered'
    | 'clothReceived'
    | 'machineStart'
    | 'machineCompletion'
    | 'alterCompletion'
    | 'sentToStitching'
    | 'receivedFromStitching'
    | 'finalDelivery';
  title: string;
  shortLabel: string;
  dateField?: keyof OrderStagesDates;
}

export const WORKFLOW_STAGES: WorkflowStageDefinition[] = [
  {
    stepNumber: 1,
    key: 'orderReceived',
    title: 'Order Received from Customer',
    shortLabel: 'Order Received',
    dateField: 'orderReceivedDate',
  },
  {
    stepNumber: 2,
    key: 'clothOrdered',
    title: 'Cloth Ordered',
    shortLabel: 'Cloth Ordered',
  },
  {
    stepNumber: 3,
    key: 'clothReceived',
    title: 'Cloth Received',
    shortLabel: 'Cloth Received',
    dateField: 'clothReceivedDate',
  },
  {
    stepNumber: 4,
    key: 'machineStart',
    title: 'Put on Machine',
    shortLabel: 'On Machine',
    dateField: 'machineStartDate',
  },
  {
    stepNumber: 5,
    key: 'machineCompletion',
    title: 'Machine Work Done',
    shortLabel: 'Machine Done',
    dateField: 'machineCompletionDate',
  },
  {
    stepNumber: 6,
    key: 'alterCompletion',
    title: 'Alter & Thread Cutting',
    shortLabel: 'Alter & Cutting',
    dateField: 'alterCompletionDate',
  },
  {
    stepNumber: 7,
    key: 'sentToStitching',
    title: 'Sent to Stitching Unit',
    shortLabel: 'Sent to Stitching',
    dateField: 'sentToStitchingDate',
  },
  {
    stepNumber: 8,
    key: 'receivedFromStitching',
    title: 'Received from Stitching Unit',
    shortLabel: 'From Stitching',
    dateField: 'receivedFromStitchingDate',
  },
  {
    stepNumber: 9,
    key: 'finalDelivery',
    title: 'Delivered to Customer',
    shortLabel: 'Delivered',
    dateField: 'finalDeliveryDate',
  },
];

export function getLocalTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toDateOnlyKey(value?: string | Date | null): string | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * Formats any ISO string / Date into DD/MM/YYYY for consistent display across UI and exports.
 */
export function formatDateDisplay(value?: string | Date | null, fallback = '—'): string {
  const key = toDateOnlyKey(value);
  if (!key) return fallback;
  const [year, month, day] = key.split('-');
  return `${day}/${month}/${year}`;
}

export function formatDateTimeDisplay(value?: string | Date | null, fallback = '—'): string {
  if (!value) return fallback;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return fallback;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function parseDDMMYYYYToISO(input: string): string | null {
  const match = input.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() + 1 !== month ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatDurationHHMM(hours?: number | null): string {
  if (hours === undefined || hours === null || Number.isNaN(Number(hours)) || Number(hours) <= 0) {
    return '00:00';
  }
  const totalMinutes = Math.round(Number(hours) * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function computeOrderMetrics(
  dates: OrderStagesDates,
  clothOrders: Pick<ClothOrderDTO, 'isReceived' | 'meters' | 'clothReceivedDate'>[] = []
): {
  currentStage: ProductionStageName;
  status: OrderStatus;
  progressPercentage: number;
  completedSteps: number;
  allClothReceived: boolean;
} {
  const totalCloth = clothOrders.length;
  const receivedCloth = clothOrders.filter((c) => c.isReceived || Boolean(c.clothReceivedDate)).length;
  const allClothReceived = totalCloth > 0 && receivedCloth === totalCloth;

  const hasOrder = Boolean(dates.orderReceivedDate);
  const hasClothOrdered = totalCloth > 0;
  const hasClothReceived = Boolean(dates.clothReceivedDate) && (totalCloth === 0 || allClothReceived);
  const hasMachineStart = Boolean(dates.machineStartDate);
  const hasMachineDone = Boolean(dates.machineCompletionDate);
  const hasAlterDone = Boolean(dates.alterCompletionDate);
  const hasSentStitching = Boolean(dates.sentToStitchingDate);
  const hasReceivedStitching = Boolean(dates.receivedFromStitchingDate);
  const hasReadyForDelivery = Boolean(dates.readyForDeliveryDate);
  const hasFinalDelivery = Boolean(dates.finalDeliveryDate);

  let currentStage: ProductionStageName = 'Waiting for Cloth';
  let completedSteps = 0;

  if (hasOrder) completedSteps = 1;
  if (hasOrder && hasClothOrdered) completedSteps = 2;
  if (hasClothReceived) {
    completedSteps = 3;
    currentStage = 'Cloth Received';
  }
  if (hasMachineStart) {
    completedSteps = 4;
    currentStage = 'On Machine';
  }
  if (hasMachineDone) {
    completedSteps = 5;
    currentStage = 'Machine Work Completed';
  }
  if (hasAlterDone) {
    completedSteps = 6;
    currentStage = 'Alter & Thread Cutting';
  }
  if (hasSentStitching) {
    completedSteps = 7;
    currentStage = 'Sent to Stitching';
  }
  if (hasReceivedStitching) {
    completedSteps = 8;
    currentStage = hasReadyForDelivery ? 'Ready for Delivery' : 'Received from Stitching';
  }
  if (hasFinalDelivery) {
    completedSteps = 9;
    currentStage = 'Completed';
  }

  let progressPercentage = Math.round((completedSteps / 9) * 100);
  if (hasReceivedStitching && hasReadyForDelivery && !hasFinalDelivery) {
    progressPercentage = 95;
  }

  let status: OrderStatus = 'In Progress';
  if (hasFinalDelivery) {
    status = 'Completed';
    progressPercentage = 100;
  } else if (completedSteps <= 1 && !hasClothOrdered) {
    status = 'Not Started';
  }

  return {
    currentStage,
    status,
    progressPercentage,
    completedSteps,
    allClothReceived,
  };
}

export function getProgressColorScheme(percentage: number): {
  barClass: string;
  textClass: string;
  bgSoftClass: string;
  hex: string;
} {
  if (percentage <= 30) {
    return {
      barClass: 'bg-red-500',
      textClass: 'text-red-700',
      bgSoftClass: 'bg-red-50 border-red-200',
      hex: '#EF4444',
    };
  }
  if (percentage <= 70) {
    return {
      barClass: 'bg-orange-500',
      textClass: 'text-orange-700',
      bgSoftClass: 'bg-orange-50 border-orange-200',
      hex: '#F97316',
    };
  }
  if (percentage < 100) {
    return {
      barClass: 'bg-blue-600',
      textClass: 'text-blue-700',
      bgSoftClass: 'bg-blue-50 border-blue-200',
      hex: '#2563EB',
    };
  }
  return {
    barClass: 'bg-emerald-600',
    textClass: 'text-emerald-700',
    bgSoftClass: 'bg-emerald-50 border-emerald-200',
    hex: '#059669',
  };
}

export interface StageValidationResult {
  valid: boolean;
  error?: string;
}

const ORDERED_DATE_FIELDS: Array<{ field: keyof OrderStagesDates; label: string }> = [
  { field: 'orderReceivedDate', label: 'Order Received Date' },
  { field: 'clothReceivedDate', label: 'Cloth Received Date' },
  { field: 'machineStartDate', label: 'Machine Start Date' },
  { field: 'machineCompletionDate', label: 'Machine Completion Date' },
  { field: 'alterCompletionDate', label: 'Alter & Thread Cutting Date' },
  { field: 'sentToStitchingDate', label: 'Sent to Stitching Date' },
  { field: 'receivedFromStitchingDate', label: 'Received from Stitching Date' },
  { field: 'readyForDeliveryDate', label: 'Ready for Delivery Date' },
  { field: 'finalDeliveryDate', label: 'Final Delivery Date' },
];

export function validateStageSequenceAndDates(
  nextDates: OrderStagesDates,
  clothOrdersCount: number,
  allClothReceived: boolean
): StageValidationResult {
  if (!toDateOnlyKey(nextDates.orderReceivedDate)) {
    return { valid: false, error: 'Order Received Date is required.' };
  }

  if (nextDates.clothReceivedDate) {
    if (clothOrdersCount === 0) {
      return {
        valid: false,
        error: 'Cannot complete Cloth Received stage before adding at least one cloth order entry.',
      };
    }
    if (!allClothReceived) {
      return {
        valid: false,
        error: 'All cloth entries must be marked as received before completing the Cloth Received stage.',
      };
    }
  }

  // Enforce strict sequence (readyForDeliveryDate is optional between receivedFromStitching and finalDelivery)
  const strictSequence: Array<{ field: keyof OrderStagesDates; label: string }> = [
    { field: 'orderReceivedDate', label: 'Order Received' },
    { field: 'clothReceivedDate', label: 'Cloth Received' },
    { field: 'machineStartDate', label: 'Put on Machine' },
    { field: 'machineCompletionDate', label: 'Machine Work Done' },
    { field: 'alterCompletionDate', label: 'Alter & Thread Cutting' },
    { field: 'sentToStitchingDate', label: 'Sent to Stitching Unit' },
    { field: 'receivedFromStitchingDate', label: 'Received from Stitching Unit' },
  ];

  for (let i = 1; i < strictSequence.length; i++) {
    const prev = strictSequence[i - 1];
    const curr = strictSequence[i];
    if (nextDates[curr.field] && !nextDates[prev.field]) {
      return {
        valid: false,
        error: `Stage "${curr.label}" cannot be completed before "${prev.label}".`,
      };
    }
  }

  if (nextDates.readyForDeliveryDate && !nextDates.receivedFromStitchingDate) {
    return {
      valid: false,
      error: 'Stage "Ready for Delivery" cannot be completed before "Received from Stitching Unit".',
    };
  }

  if (nextDates.finalDeliveryDate && !nextDates.receivedFromStitchingDate) {
    return {
      valid: false,
      error: 'Stage "Delivered to Customer" cannot be completed before "Received from Stitching Unit".',
    };
  }

  // Enforce chronological order among all populated dates
  let lastPopulated: { label: string; key: string } | null = null;
  for (const item of ORDERED_DATE_FIELDS) {
    const raw = nextDates[item.field];
    if (!raw) continue;
    const dateKey = toDateOnlyKey(String(raw));
    if (!dateKey) {
      return { valid: false, error: `Invalid date format for ${item.label}.` };
    }
    if (lastPopulated && dateKey < lastPopulated.key) {
      return {
        valid: false,
        error: `${item.label} (${formatDateDisplay(dateKey)}) cannot be earlier than ${lastPopulated.label} (${formatDateDisplay(lastPopulated.key)}).`,
      };
    }
    lastPopulated = { label: item.label, key: dateKey };
  }

  return { valid: true };
}
