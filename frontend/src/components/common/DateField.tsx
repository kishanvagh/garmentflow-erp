import React, { useEffect, useState } from 'react';
import { Calendar } from 'lucide-react';
import {
  formatDateDisplay,
  getLocalTodayISO,
  parseDDMMYYYYToISO,
  toDateOnlyKey,
} from '@garment/shared';

interface DateFieldProps {
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
  required?: boolean;
  disabled?: boolean;
  autoCaptureToday?: boolean;
  placeholder?: string;
  className?: string;
}

/**
 * Displays and accepts dates strictly in DD/MM/YYYY format while keeping
 * an integrated native calendar picker directly tappable on iOS, Android, and desktop.
 */
export const DateField: React.FC<DateFieldProps> = ({
  value,
  onChange,
  required = false,
  disabled = false,
  autoCaptureToday = true,
  placeholder = 'DD/MM/YYYY',
  className = '',
}) => {
  const [text, setText] = useState(() => (value ? formatDateDisplay(value, '') : ''));

  useEffect(() => {
    setText(value ? formatDateDisplay(value, '') : '');
  }, [value]);

  const captureTodayIfEmpty = () => {
    if (!disabled && autoCaptureToday && !value) {
      const today = getLocalTodayISO();
      onChange(today);
      setText(formatDateDisplay(today, ''));
    }
  };

  const handleTextChange = (raw: string) => {
    setText(raw);
    if (!raw.trim()) {
      onChange('');
      return;
    }
    const iso = parseDDMMYYYYToISO(raw);
    if (iso) {
      onChange(iso);
    }
  };

  const handleBlur = () => {
    if (!text.trim()) {
      onChange('');
      return;
    }
    const iso = parseDDMMYYYYToISO(text);
    if (iso) {
      onChange(iso);
      setText(formatDateDisplay(iso, ''));
    } else {
      setText(value ? formatDateDisplay(value, '') : '');
    }
  };

  const handlePickerClick = (e: React.MouseEvent<HTMLInputElement>) => {
    if (disabled) return;
    captureTodayIfEmpty();
    if (typeof e.currentTarget.showPicker === 'function') {
      try {
        e.currentTarget.showPicker();
      } catch {
        // Mobile Safari/Chrome open the native picker automatically from the direct tap
      }
    }
  };

  return (
    <div className={`relative flex items-center ${className}`}>
      <input
        type="text"
        inputMode="numeric"
        required={required}
        disabled={disabled}
        value={text}
        onFocus={captureTodayIfEmpty}
        onClick={captureTodayIfEmpty}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleBlur}
        placeholder={placeholder}
        className="tabular-nums min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-3.5 pr-12 text-sm font-medium text-slate-900 transition placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15 disabled:bg-slate-100"
      />
      {/* Native <input type="date"> overlays the full 44x44 calendar trigger so mobile OS taps hit it directly */}
      <div
        className={`absolute right-0.5 top-1/2 flex h-10 w-11 -translate-y-1/2 items-center justify-center overflow-hidden rounded-lg transition ${
          disabled
            ? 'cursor-not-allowed text-slate-300'
            : 'text-indigo-600 hover:bg-slate-100 active:bg-slate-200'
        }`}
      >
        <Calendar className="pointer-events-none h-4 w-4 shrink-0" />
        <input
          type="date"
          aria-label="Open calendar"
          disabled={disabled}
          value={toDateOnlyKey(value) || ''}
          onTouchStart={captureTodayIfEmpty}
          onClick={handlePickerClick}
          onChange={(e) => onChange(e.target.value)}
          className="date-native-trigger absolute inset-0 z-10 h-full w-full cursor-pointer border-0 bg-transparent text-[16px] opacity-0 disabled:cursor-not-allowed"
        />
      </div>
    </div>
  );
};
