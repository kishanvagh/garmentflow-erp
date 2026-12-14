import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Phone, UserCheck } from 'lucide-react';
import { AttendanceDTO, EmployeeDTO, formatDateDisplay, formatDurationHHMM } from '@garment/shared';
import { apiRequest } from '../../services/api';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { AttendanceBadge } from '../../components/common/StatusBadge';

interface EmployeeProfileResponse {
  employee: EmployeeDTO;
  currentMonthSummary: {
    presentDays: number;
    absentDays: number;
    halfDays: number;
    lateDays: number;
    totalWorkingHours: number;
  };
  recentAttendance: AttendanceDTO[];
}

export const EmployeeDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<EmployeeProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const loadProfile = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<EmployeeProfileResponse>(`/employees/${id}`);
      setData(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  if (loading && !data) return <LoadingState label="Loading employee profile..." variant="cards" />;
  if (!data) return <ErrorBanner error={error} onRetry={loadProfile} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <Link
          to="/admin/employees"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {data.employee.fullName}
            </h1>
            <span className="rounded-lg bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
              {data.employee.employeeId}
            </span>
          </div>
          <div className="tabular-nums mt-1 flex flex-wrap items-center gap-4 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-slate-400" />
              {data.employee.department}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-4 w-4 text-slate-400" />
              {data.employee.phone}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-slate-400" />
              Joined {formatDateDisplay(data.employee.joiningDate)}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-5">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <p className="text-xs font-semibold text-emerald-700">Present (Month)</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-emerald-900">
            {data.currentMonthSummary.presentDays}
          </p>
        </div>
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
          <p className="text-xs font-semibold text-blue-700">Late</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-blue-900">
            {data.currentMonthSummary.lateDays}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <p className="text-xs font-semibold text-amber-700">Half Day</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-amber-900">
            {data.currentMonthSummary.halfDays}
          </p>
        </div>
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4">
          <p className="text-xs font-semibold text-red-700">Absent</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-red-900">
            {data.currentMonthSummary.absentDays}
          </p>
        </div>
        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:col-span-1">
          <p className="text-xs font-semibold text-slate-600">Total Duration</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-slate-900">
            {formatDurationHHMM(data.currentMonthSummary.totalWorkingHours)}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <h2 className="mb-4 text-base font-bold text-slate-900">Recent Attendance Records</h2>
        {data.recentAttendance.length === 0 ? (
          <p className="text-sm text-slate-500">No attendance history recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.recentAttendance.map((rec) => (
              <div key={rec._id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="tabular-nums font-semibold text-slate-900">
                    {formatDateDisplay(rec.attendanceDate)}
                  </p>
                  <p className="tabular-nums text-xs text-slate-500">
                    In: {rec.checkInTime || '—'} · Out: {rec.checkOutTime || '—'} · Duration:{' '}
                    {formatDurationHHMM(rec.totalWorkingHours)} ({rec.source})
                  </p>
                </div>
                <AttendanceBadge status={rec.status} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
