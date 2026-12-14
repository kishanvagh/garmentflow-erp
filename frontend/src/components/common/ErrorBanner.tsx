import React from 'react';
import { AlertTriangle, Database, RefreshCw, WifiOff } from 'lucide-react';
import { ApiError } from '../../services/api';

interface ErrorBannerProps {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({ error, onRetry, className = '' }) => {
  if (!error) return null;

  const isApiErr = error instanceof ApiError;
  const message = error instanceof Error ? error.message : String(error);

  let Icon = AlertTriangle;
  let title = 'Something went wrong';
  if (isApiErr && error.isNetworkError) {
    Icon = WifiOff;
    title = 'Network Connection Issue';
  } else if (isApiErr && error.isDatabaseError) {
    Icon = Database;
    title = 'Cloud Database Unavailable';
  }

  return (
    <div
      className={`rounded-xl border border-red-200 bg-red-50 p-4 text-red-900 shadow-sm ${className}`}
      role="alert"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Icon className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div>
            <p className="text-sm font-semibold">{title}</p>
            <p className="mt-0.5 text-sm text-red-700">{message}</p>
          </div>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700"
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </button>
        )}
      </div>
    </div>
  );
};
