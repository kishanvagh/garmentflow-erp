import React, { useEffect, useRef, useState } from 'react';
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
 * an integrated native calendar picker and auto-capturing today's date when empty.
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
  const nativePickerRef = useRef<HTMLInputElement>(null);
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

  const openPicker = () => {
    if (disabled) return;
    captureTodayIfEmpty();
    const el = nativePickerRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
        return;
      } catch {
        // Fallback below
      }
    }
    el.focus();
    el.click();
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
        className="tabular-nums min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-3.5 pr-11 text-sm font-medium text-slate-900 transition placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15 disabled:bg-slate-100"
      />
      <button
        type="button"
        disabled={disabled}
        onClick={openPicker}
        aria-label="Open calendar"
        className="absolute right-1.5 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-indigo-600"
      >
        <Calendar className="h-4 w-4" />
      </button>
      <input
        ref={nativePickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={toDateOnlyKey(value) || ''}
        onChange={(e) => onChange(e.target.value)}
        className="pointer-events-none absolute right-2 h-0 w-0 opacity-0"
      />
    </div>
  );
};
