import React from 'react';
import { Loader2 } from 'lucide-react';

export const LoadingState: React.FC<{ label?: string; variant?: 'cards' | 'table' | 'spinner' }> = ({
  label = 'Loading data...',
  variant = 'cards',
}) => {
  if (variant === 'spinner') {
    return (
      <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-8 shadow-card">
        <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
        <p className="text-sm font-medium text-slate-500">{label}</p>
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="h-4 w-40 animate-pulse rounded-md bg-slate-200" />
          <div className="h-4 w-24 animate-pulse rounded-md bg-slate-100" />
        </div>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 py-2">
            <div className="h-4 w-1/4 animate-pulse rounded-md bg-slate-200" />
            <div className="h-4 w-1/5 animate-pulse rounded-md bg-slate-100" />
            <div className="h-4 w-1/6 animate-pulse rounded-md bg-slate-100" />
            <div className="ml-auto h-3 w-28 animate-pulse rounded-full bg-slate-200" />
          </div>
        ))}
        <p className="pt-1 text-center text-xs font-medium text-slate-400">{label}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <div className="mb-3 h-9 w-9 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-7 w-14 animate-pulse rounded-md bg-slate-200" />
            <div className="mt-2 h-3 w-20 animate-pulse rounded-md bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
        <div className="mb-4 h-4 w-48 animate-pulse rounded-md bg-slate-200" />
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
        </div>
        <p className="mt-4 text-center text-xs font-medium text-slate-400">{label}</p>
      </div>
    </div>
  );
};
