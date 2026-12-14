import React from 'react';
import { getProgressColorScheme } from '@garment/shared';

interface ProgressBarProps {
  percentage: number;
  showLabel?: boolean;
  heightClass?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  percentage,
  showLabel = true,
  heightClass = 'h-2',
}) => {
  const clamped = Math.max(0, Math.min(100, percentage));
  const scheme = getProgressColorScheme(clamped);

  return (
    <div className="w-full">
      {showLabel && (
        <div className="mb-1.5 flex items-center justify-between text-xs font-medium">
          <span className="text-slate-500">Completion</span>
          <span className={`tabular-nums font-bold ${scheme.textClass}`}>{clamped}%</span>
        </div>
      )}
      <div className={`w-full overflow-hidden rounded-full bg-slate-200/80 ${heightClass}`}>
        <div
          className={`${heightClass} rounded-full transition-all duration-500 ease-out ${scheme.barClass}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};
