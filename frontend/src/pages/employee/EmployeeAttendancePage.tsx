import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, List, User } from 'lucide-react';
import {
  AttendanceDTO,
  AttendanceMonthlySummary,
  formatDateDisplay,
  formatDurationHHMM,
  toDateOnlyKey,
} from '@garment/shared';
import { apiRequest } from '../../services/api';
import { EmployeeLayout } from '../../components/layout/EmployeeLayout';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { AttendanceBadge } from '../../components/common/StatusBadge';

interface MyAttendanceResponse {
  employee: {
    id: string;
    employeeId: string;
    fullName: string;
    department: string;
    status: string;
  };
  month: number;
  year: number;
  summary: AttendanceMonthlySummary;
  records: AttendanceDTO[];
}

export const EmployeeAttendancePage: React.FC = () => {
  const now = new Date();
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [year, setYear] = useState(now.getUTCFullYear());
  const [view, setView] = useState<'calendar' | 'table'>('calendar');

  const [data, setData] = useState<MyAttendanceResponse | null>(null);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const loadMyAttendance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<MyAttendanceResponse>(
        `/attendance/my?month=${month}&year=${year}`
      );
      setData(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    void loadMyAttendance();
  }, [loadMyAttendance]);

  const calendarMeta = useMemo(() => {
    const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const byDate = new Map<string, AttendanceDTO>();
    for (const r of data?.records || []) {
      const k = toDateOnlyKey(r.attendanceDate);
      if (k) byDate.set(k, r);
    }
    return { totalDays, firstWeekday, byDate };
  }, [data, month, year]);

  const monthLabel = new Date(year, month - 1, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <EmployeeLayout>
      <div className="space-y-5">
        {/* Employee Profile Card */}
        {data && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#172554] text-white shadow-xs">
                  <User className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-slate-900">{data.employee.fullName}</h1>
                  <p className="text-sm font-medium text-slate-600">
                    ID: <span className="font-bold text-indigo-600">{data.employee.employeeId}</span>{' '}
                    · {data.employee.department}
                  </p>
                </div>
              </div>
              <div className="w-fit rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-bold text-indigo-700">
                {monthLabel}
              </div>
            </div>
          </div>
        )}

        {/* Month & Year Picker + View Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <div className="flex flex-wrap gap-2">
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {new Date(2026, m - 1, 1).toLocaleString('en-US', { month: 'long' })}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={2020}
              max={2100}
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="tabular-nums min-h-[44px] w-24 rounded-xl border border-slate-200 px-3 text-sm font-medium"
            />
          </div>

          <div className="flex w-full gap-1.5 rounded-xl bg-slate-100 p-1 sm:w-auto">
            <button
              type="button"
              onClick={() => setView('calendar')}
              className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition sm:min-h-[38px] sm:flex-initial ${
                view === 'calendar' ? 'bg-[#172554] text-white' : 'text-slate-600'
              }`}
            >
              <Calendar className="h-4 w-4" />
              Calendar
            </button>
            <button
              type="button"
              onClick={() => setView('table')}
              className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition sm:min-h-[38px] sm:flex-initial ${
                view === 'table' ? 'bg-[#172554] text-white' : 'text-slate-600'
              }`}
            >
              <List className="h-4 w-4" />
              History List
            </button>
          </div>
        </div>

        <ErrorBanner error={error} onRetry={loadMyAttendance} />

        {loading && !data ? (
          <LoadingState label="Loading your attendance..." variant="cards" />
        ) : (
          data && (
            <>
              {/* Monthly Attendance Summary (Green, Red, Orange, Blue indicators) */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-xs font-semibold text-emerald-700">Present Days</p>
                  <p className="tabular-nums mt-1 text-2xl font-bold text-emerald-900">
                    {data.summary.presentDays}
                  </p>
                </div>
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
                  <p className="text-xs font-semibold text-red-700">Absent Days</p>
                  <p className="tabular-nums mt-1 text-2xl font-bold text-red-900">
                    {data.summary.absentDays}
                  </p>
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-xs font-semibold text-amber-700">Half Days</p>
                  <p className="tabular-nums mt-1 text-2xl font-bold text-amber-900">
                    {data.summary.halfDays}
                  </p>
                </div>
                <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4">
                  <p className="text-xs font-semibold text-blue-700">Late Arrivals</p>
                  <p className="tabular-nums mt-1 text-2xl font-bold text-blue-900">
                    {data.summary.lateDays}
                  </p>
                </div>
                <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:col-span-1">
                  <p className="text-xs font-semibold text-slate-600">Total Duration</p>
                  <p className="tabular-nums mt-1 text-2xl font-bold text-slate-900">
                    {formatDurationHHMM(data.summary.totalWorkingHours)}
                  </p>
                </div>
              </div>

              {view === 'calendar' ? (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-card sm:p-5">
                  <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-500 sm:gap-1.5 sm:text-xs">
                    {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, idx) => (
                      <div key={idx} className="py-1 sm:hidden">
                        {d}
                      </div>
                    ))}
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                      <div key={d} className="hidden py-1.5 sm:block">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                    {Array.from({ length: calendarMeta.firstWeekday }).map((_, i) => (
                      <div key={`e-${i}`} className="min-h-[54px] rounded-xl bg-slate-50 sm:min-h-[68px]" />
                    ))}
                    {Array.from({ length: calendarMeta.totalDays }, (_, i) => i + 1).map((day) => {
                      const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(
                        2,
                        '0'
                      )}`;
                      const rec = calendarMeta.byDate.get(key);
                      const isSelected = selectedDayKey === key;
                      const shortCode =
                        rec?.status === 'Present'
                          ? 'P'
                          : rec?.status === 'Absent'
                          ? 'A'
                          : rec?.status === 'Half Day'
                          ? 'HD'
                          : rec?.status === 'Late'
                          ? 'L'
                          : '';
                      const cellBg =
                        rec?.status === 'Present'
                          ? 'border-emerald-200 bg-emerald-50'
                          : rec?.status === 'Absent'
                          ? 'border-red-200 bg-red-50'
                          : rec?.status === 'Half Day'
                          ? 'border-amber-200 bg-amber-50'
                          : rec?.status === 'Late'
                          ? 'border-blue-200 bg-blue-50'
                          : 'border-slate-200 bg-white';
                      return (
                        <button
                          type="button"
                          key={key}
                          onClick={() => setSelectedDayKey(key)}
                          className={`min-h-[54px] rounded-xl border p-1 text-left transition sm:min-h-[68px] sm:p-1.5 ${cellBg} ${
                            isSelected ? 'ring-2 ring-indigo-600' : ''
                          }`}
                        >
                          <p className="tabular-nums text-[11px] font-bold text-slate-800 sm:text-xs">
                            {day}
                          </p>
                          {rec && (
                            <div className="mt-0.5 sm:mt-1">
                              <p className="text-[10px] font-extrabold text-slate-900 sm:hidden">
                                {shortCode}
                              </p>
                              <p className="hidden truncate text-[10px] font-bold text-slate-900 sm:block">
                                {rec.status}
                              </p>
                              {rec.checkInTime && (
                                <p className="tabular-nums hidden truncate text-[9px] text-slate-600 sm:block">
                                  {rec.checkInTime}
                                </p>
                              )}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {selectedDayKey && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 text-xs">
                      <p className="tabular-nums font-bold text-slate-900">
                        {formatDateDisplay(selectedDayKey)}
                      </p>
                      {calendarMeta.byDate.get(selectedDayKey) ? (
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                          <span className="tabular-nums text-slate-600">
                            In: {calendarMeta.byDate.get(selectedDayKey)?.checkInTime || '—'} · Out:{' '}
                            {calendarMeta.byDate.get(selectedDayKey)?.checkOutTime || '—'} ·{' '}
                            {formatDurationHHMM(
                              calendarMeta.byDate.get(selectedDayKey)?.totalWorkingHours
                            )}
                          </span>
                          <AttendanceBadge status={calendarMeta.byDate.get(selectedDayKey)!.status} />
                        </div>
                      ) : (
                        <p className="mt-0.5 text-slate-500">No attendance recorded for this date.</p>
                      )}
                    </div>
                  )}
                </div>
              ) : data.records.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                  No attendance records available for {monthLabel}.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {data.records.map((rec) => (
                    <div
                      key={rec._id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-card"
                    >
                      <div>
                        <p className="tabular-nums font-bold text-slate-900">
                          {formatDateDisplay(rec.attendanceDate)}
                        </p>
                        <p className="tabular-nums mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                          <Clock className="h-3.5 w-3.5" />
                          In: {rec.checkInTime || '—'} · Out: {rec.checkOutTime || '—'} ·{' '}
                          {formatDurationHHMM(rec.totalWorkingHours)}
                        </p>
                      </div>
                      <AttendanceBadge status={rec.status} />
                    </div>
                  ))}
                </div>
              )}
            </>
          )
        )}
      </div>
    </EmployeeLayout>
  );
};
