import React from 'react';
import { AttendanceStatus, OrderStatus, ProductionStageName } from '@garment/shared';

export const OrderStatusBadge: React.FC<{ status: OrderStatus }> = ({ status }) => {
  const styles: Record<OrderStatus, string> = {
    'Not Started': 'bg-slate-100 text-slate-700 border-slate-200',
    'In Progress': 'bg-indigo-50 text-indigo-700 border-indigo-200',
    Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };
  const dot: Record<OrderStatus, string> = {
    'Not Started': 'bg-slate-400',
    'In Progress': 'bg-indigo-600',
    Completed: 'bg-emerald-600',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot[status]}`} />
      {status}
    </span>
  );
};

export const StageBadge: React.FC<{ stage: ProductionStageName }> = ({ stage }) => {
  const color =
    stage === 'Completed'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : stage === 'Waiting for Cloth'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : stage === 'Ready for Delivery'
      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
      : 'bg-slate-100 text-slate-800 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold ${color}`}
    >
      {stage}
    </span>
  );
};

export const AttendanceBadge: React.FC<{ status: AttendanceStatus }> = ({ status }) => {
  const styles: Record<AttendanceStatus, string> = {
    Present: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Absent: 'bg-red-50 text-red-700 border-red-200',
    'Half Day': 'bg-amber-50 text-amber-700 border-amber-200',
    Late: 'bg-blue-50 text-blue-700 border-blue-200',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[status]}`}
    >
      {status}
    </span>
  );
};
