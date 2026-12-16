import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Copy,
  Download,
  Edit2,
  FileSpreadsheet,
  Fingerprint,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AttendanceDTO,
  AttendanceMonthlySummary,
  AttendanceStatus,
  AttendanceUploadDTO,
  EmployeeDTO,
  formatDateDisplay,
  formatDateTimeDisplay,
  formatDurationHHMM,
  toDateOnlyKey,
} from '@garment/shared';
import { apiRequest, getApiBaseUrl, getStoredToken } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { exportToExcel, exportToPdf } from '../../services/exportService';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { AttendanceBadge } from '../../components/common/StatusBadge';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { DateField } from '../../components/common/DateField';
import { ModalPortal } from '../../components/common/ModalPortal';

const STATUS_OPTIONS: AttendanceStatus[] = ['Present', 'Absent', 'Half Day', 'Late'];

export const AttendancePage: React.FC = () => {
  const { showToast } = useToast();
  const now = new Date();
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [year, setYear] = useState(now.getUTCFullYear());
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');

  const [employees, setEmployees] = useState<EmployeeDTO[]>([]);
  const [records, setRecords] = useState<AttendanceDTO[]>([]);
  const [summary, setSummary] = useState<AttendanceMonthlySummary | null>(null);
  const [uploads, setUploads] = useState<AttendanceUploadDTO[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'calendar' | 'uploads'>('table');
  const [selectedCalDay, setSelectedCalDay] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AttendanceDTO | null>(null);
  const [formEmpId, setFormEmpId] = useState('');
  const [formDate, setFormDate] = useState(now.toISOString().slice(0, 10));
  const [formCheckIn, setFormCheckIn] = useState('09:00');
  const [formCheckOut, setFormCheckOut] = useState('18:00');
  const [formStatus, setFormStatus] = useState<AttendanceStatus>('Present');
  const [formNotes, setFormNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<AttendanceUploadDTO | null>(null);
  const [importing, setImporting] = useState(false);

  const [smartOfficeOpen, setSmartOfficeOpen] = useState(false);
  const [smartOfficeStatus, setSmartOfficeStatus] = useState<{
    syncKey: string;
    lastSyncAt: string | null;
    lastBatch: AttendanceUploadDTO | null;
  } | null>(null);
  const [regeneratingKey, setRegeneratingKey] = useState(false);
  const [bundleApiUrl, setBundleApiUrl] = useState('');
  const [bundleMdbPath, setBundleMdbPath] = useState('');
  const [downloadingBundle, setDownloadingBundle] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AttendanceDTO | null>(null);

  const loadEmployees = useCallback(async () => {
    const res = await apiRequest<{ employees: EmployeeDTO[] }>('/employees');
    setEmployees(res.employees);
    if (res.employees.length > 0 && !formEmpId) {
      setFormEmpId(res.employees[0]._id);
    }
  }, [formEmpId]);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        month: String(month),
        year: String(year),
      });
      if (selectedEmployeeId) qs.set('employeeId', selectedEmployeeId);
      const [attRes, uploadRes, soRes] = await Promise.all([
        apiRequest<{
          records: AttendanceDTO[];
          summary: AttendanceMonthlySummary;
        }>(`/attendance?${qs.toString()}`),
        apiRequest<{ uploads: AttendanceUploadDTO[] }>('/attendance/uploads'),
        apiRequest<{
          syncKey: string;
          lastSyncAt: string | null;
          lastBatch: AttendanceUploadDTO | null;
        }>('/attendance/smartoffice-status'),
      ]);
      setRecords(attRes.records);
      setSummary(attRes.summary);
      setUploads(uploadRes.uploads);
      setSmartOfficeStatus(soRes);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [month, year, selectedEmployeeId]);

  useEffect(() => {
    void loadEmployees().catch(setError);
  }, []);

  useEffect(() => {
    void loadAttendance();
  }, [loadAttendance]);

  const openAddModal = () => {
    setEditing(null);
    setFormError(null);
    setFormEmpId(selectedEmployeeId || employees[0]?._id || '');
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormCheckIn('09:00');
    setFormCheckOut('18:00');
    setFormStatus('Present');
    setFormNotes('');
    setModalOpen(true);
  };

  const openEditModal = (rec: AttendanceDTO) => {
    setEditing(rec);
    setFormError(null);
    setFormEmpId(typeof rec.employee === 'string' ? rec.employee : rec.employee._id);
    setFormDate(toDateOnlyKey(rec.attendanceDate) || '');
    setFormCheckIn(rec.checkInTime || '');
    setFormCheckOut(rec.checkOutTime || '');
    setFormStatus(rec.status);
    setFormNotes(rec.notes || '');
    setModalOpen(true);
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await apiRequest(`/attendance/${editing._id}`, {
          method: 'PUT',
          body: JSON.stringify({
            checkInTime: formCheckIn || null,
            checkOutTime: formCheckOut || null,
            status: formStatus,
            notes: formNotes,
          }),
        });
        showToast('Attendance record updated.', 'success');
      } else {
        await apiRequest('/attendance', {
          method: 'POST',
          body: JSON.stringify({
            employeeId: formEmpId,
            attendanceDate: formDate,
            checkInTime: formCheckIn || null,
            checkOutTime: formCheckOut || null,
            status: formStatus,
            notes: formNotes,
          }),
        });
        showToast('Attendance record added.', 'success');
      }
      setModalOpen(false);
      await loadAttendance();
    } catch (err) {
      setFormError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecord = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/attendance/${deleteTarget._id}`, { method: 'DELETE' });
      showToast('Attendance record deleted.', 'info');
      setDeleteTarget(null);
      await loadAttendance();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) return;
    setImporting(true);
    setFormError(null);
    setImportResult(null);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      const res = await apiRequest<{ batch: AttendanceUploadDTO }>('/attendance/import', {
        method: 'POST',
        body: fd,
      });
      setImportResult(res.batch);
      setImportFile(null);
      showToast(`Imported ${res.batch.importedCount} attendance records.`, 'success');
      await loadAttendance();
    } catch (err) {
      setFormError(err);
    } finally {
      setImporting(false);
    }
  };

  const downloadSampleTemplate = () => {
    const csv = [
      'employeeId,attendanceDate,checkInTime,checkOutTime,status',
      'EMP-001,2026-12-01,09:00,18:00,Present',
      'EMP-002,2026-12-01,09:35,18:00,Late',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fingerprint_attendance_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const calendarDays = useMemo(() => {
    const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const map = new Map<string, AttendanceDTO[]>();
    for (const r of records) {
      const key = toDateOnlyKey(r.attendanceDate) || '';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(r);
    }
    return { totalDays, firstWeekday, map };
  }, [records, month, year]);

  const resolvedApiUrl = useMemo(() => {
    const base = getApiBaseUrl();
    if (base.startsWith('http://') || base.startsWith('https://')) return base;
    if (typeof window !== 'undefined') return `${window.location.origin}${base}`;
    return 'http://localhost:5001/api';
  }, []);

  useEffect(() => {
    if (!bundleApiUrl) {
      setBundleApiUrl(resolvedApiUrl);
    }
  }, [resolvedApiUrl, bundleApiUrl]);

  const handleDownloadSmartOfficeBundle = async () => {
    setDownloadingBundle(true);
    try {
      const qs = new URLSearchParams({
        apiUrl: bundleApiUrl.trim() || resolvedApiUrl,
        mdbPath: bundleMdbPath.trim(),
      });
      const token = getStoredToken();
      const res = await fetch(`${getApiBaseUrl()}/attendance/smartoffice-bundle?${qs.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Failed to generate SmartOffice Sync Kit.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'GarmentFlow-SmartOffice-Sync.zip';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Downloaded GarmentFlow-SmartOffice-Sync.zip!', 'success');
    } catch (err) {
      setError(err);
    } finally {
      setDownloadingBundle(false);
    }
  };

  const handleRegenerateSyncKey = async () => {
    setRegeneratingKey(true);
    try {
      const res = await apiRequest<{ smartOfficeSyncKey: string }>(
        '/settings/regenerate-sync-key',
        { method: 'POST' }
      );
      setSmartOfficeStatus((prev) =>
        prev ? { ...prev, syncKey: res.smartOfficeSyncKey } : prev
      );
      showToast('New SmartOffice Sync Key generated.', 'success');
    } catch (err) {
      setError(err);
    } finally {
      setRegeneratingKey(false);
    }
  };

  const handleDownloadSmartOfficeConfig = () => {
    if (!smartOfficeStatus?.syncKey) return;
    const cfg = {
      mdbPath: bundleMdbPath.trim(),
      apiUrl: bundleApiUrl.trim() || resolvedApiUrl,
      syncKey: smartOfficeStatus.syncKey,
      deviceName: 'SmartOffice Suite 20.71 (MS Access)',
      lookbackDays: 7,
      employeeTable: '',
      logTablePattern: '',
    };
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'config.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded SmartOffice config.json.', 'success');
  };

  const handleExportExcel = () => {
    exportToExcel({
      fileName: `Attendance_${String(month).padStart(2, '0')}_${year}.xlsx`,
      sheetName: 'Attendance',
      rows: records.map((r) => ({
        Date: formatDateDisplay(r.attendanceDate, ''),
        EmployeeID: r.employeeCode,
        EmployeeName: typeof r.employee === 'object' ? r.employee.fullName : '',
        CheckIn: r.checkInTime || '-',
        CheckOut: r.checkOutTime || '-',
        Status: r.status,
        Duration: formatDurationHHMM(r.totalWorkingHours),
        Source: r.source,
      })),
    });
    showToast('Excel report downloaded.', 'success');
  };

  const handleExportPdf = () => {
    exportToPdf({
      fileName: `Attendance_${String(month).padStart(2, '0')}_${year}.pdf`,
      title: `Employee Attendance Report (${String(month).padStart(2, '0')}/${year})`,
      subtitle: selectedEmployeeId
        ? `Filtered for selected employee`
        : `All Employees · ${records.length} records`,
      columns: ['Date', 'Emp ID', 'Name', 'In', 'Out', 'Status', 'Duration', 'Source'],
      rows: records.map((r) => [
        formatDateDisplay(r.attendanceDate, ''),
        r.employeeCode,
        typeof r.employee === 'object' ? r.employee.fullName : '',
        r.checkInTime || '-',
        r.checkOutTime || '-',
        r.status,
        formatDurationHHMM(r.totalWorkingHours),
        r.source,
      ]),
    });
    showToast('PDF report downloaded.', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Attendance Management
          </h1>
          <p className="text-sm text-slate-500">
            Manual attendance, fingerprint machine file import, and monthly history
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSmartOfficeOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 text-sm font-semibold text-indigo-700 shadow-card hover:bg-indigo-100"
          >
            <Fingerprint className="h-4 w-4" />
            SmartOffice Sync
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setImportResult(null);
              setImportModalOpen(true);
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 shadow-card hover:bg-slate-50"
          >
            <Upload className="h-4 w-4 text-indigo-600" />
            Import File
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Attendance
          </button>
        </div>
      </div>

      {/* Filters & Export Bar */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-5">
        <select
          value={selectedEmployeeId}
          onChange={(e) => setSelectedEmployeeId(e.target.value)}
          className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium"
        >
          <option value="">All Employees</option>
          {employees.map((e) => (
            <option key={e._id} value={e._id}>
              {e.employeeId} — {e.fullName}
            </option>
          ))}
        </select>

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
          className="tabular-nums min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-medium"
        />

        <button
          type="button"
          onClick={handleExportExcel}
          disabled={records.length === 0}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
        >
          <FileSpreadsheet className="h-4 w-4" />
          Export Excel
        </button>

        <button
          type="button"
          onClick={handleExportPdf}
          disabled={records.length === 0}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          Export PDF
        </button>
      </div>

      {/* Summary Counts */}
      {summary && (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-5">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
            <p className="text-xs font-semibold text-emerald-700">Present</p>
            <p className="tabular-nums mt-1 text-2xl font-bold text-emerald-900">
              {summary.presentDays}
            </p>
          </div>
          <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
            <p className="text-xs font-semibold text-blue-700">Late</p>
            <p className="tabular-nums mt-1 text-2xl font-bold text-blue-900">
              {summary.lateDays}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <p className="text-xs font-semibold text-amber-700">Half Day</p>
            <p className="tabular-nums mt-1 text-2xl font-bold text-amber-900">
              {summary.halfDays}
            </p>
          </div>
          <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4">
            <p className="text-xs font-semibold text-red-700">Absent</p>
            <p className="tabular-nums mt-1 text-2xl font-bold text-red-900">
              {summary.absentDays}
            </p>
          </div>
          <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:col-span-1">
            <p className="text-xs font-semibold text-slate-600">Total Duration</p>
            <p className="tabular-nums mt-1 text-2xl font-bold text-slate-900">
              {formatDurationHHMM(summary.totalWorkingHours)}
            </p>
          </div>
        </div>
      )}

      {/* View Switcher */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-card sm:w-fit">
        {[
          { key: 'table', label: 'Attendance Records' },
          { key: 'calendar', label: 'Calendar View' },
          { key: 'uploads', label: `Import History (${uploads.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setViewMode(t.key as typeof viewMode)}
            className={`min-h-[44px] flex-1 rounded-xl px-4 text-sm font-semibold transition sm:min-h-[40px] sm:flex-initial ${
              viewMode === t.key ? 'bg-[#172554] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <ErrorBanner error={error} onRetry={loadAttendance} />

      {loading && records.length === 0 ? (
        <LoadingState label="Loading attendance..." variant="table" />
      ) : viewMode === 'uploads' ? (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <h2 className="text-base font-bold text-slate-900">
            Fingerprint &amp; File Upload History
          </h2>
          {uploads.length === 0 ? (
            <p className="text-sm text-slate-500">No attendance files have been imported yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {uploads.map((u) => (
                <div
                  key={u._id}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {u.fileName} ({u.source})
                    </p>
                    <p className="tabular-nums text-xs text-slate-500">
                      Uploaded by:{' '}
                      {typeof u.uploadedBy === 'object' ? u.uploadedBy.fullName : 'Admin'} ·{' '}
                      {formatDateTimeDisplay(u.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-700 border border-emerald-200">
                      Imported: {u.importedCount}
                    </span>
                    {Boolean(u.updatedCount) && (
                      <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-indigo-700 border border-indigo-200">
                        Updated: {u.updatedCount}
                      </span>
                    )}
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700">
                      Duplicates Skipped: {u.skippedDuplicates}
                    </span>
                    {u.errorCount > 0 && (
                      <span className="rounded-lg bg-red-50 px-2.5 py-1 text-red-700 border border-red-200">
                        Errors: {u.errorCount}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : viewMode === 'calendar' ? (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-card sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="tabular-nums flex items-center gap-2 text-base font-bold text-slate-900">
              <Calendar className="h-5 w-5 text-indigo-600" />
              Monthly Calendar ({String(month).padStart(2, '0')}/{year})
            </h2>
            {!selectedEmployeeId && (
              <span className="text-xs text-slate-500">
                Tap any day to inspect attendance · Select an employee above to filter.
              </span>
            )}
          </div>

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
            {Array.from({ length: calendarDays.firstWeekday }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[54px] rounded-xl bg-slate-50/50 sm:min-h-[72px]" />
            ))}
            {Array.from({ length: calendarDays.totalDays }, (_, i) => i + 1).map((day) => {
              const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(
                2,
                '0'
              )}`;
              const dayRecords = calendarDays.map.get(key) || [];
              const isSelected = selectedCalDay === key;
              return (
                <button
                  type="button"
                  key={key}
                  onClick={() => setSelectedCalDay(key)}
                  className={`min-h-[54px] rounded-xl border border-slate-200 bg-slate-50/40 p-1 text-left transition sm:min-h-[76px] sm:p-1.5 ${
                    isSelected ? 'ring-2 ring-indigo-600 bg-indigo-50/40' : ''
                  }`}
                >
                  <p className="tabular-nums text-[11px] font-bold text-slate-700 sm:text-xs">
                    {day}
                  </p>
                  {dayRecords.length > 0 && (
                    <>
                      <p className="mt-1 inline-flex rounded bg-indigo-100 px-1 py-0.5 text-[10px] font-bold text-indigo-700 sm:hidden">
                        {dayRecords.length}
                      </p>
                      <div className="mt-1 hidden space-y-1 sm:block">
                        {dayRecords.slice(0, 2).map((r) => (
                          <div
                            key={r._id}
                            className="truncate rounded border border-slate-200 bg-white px-1 py-0.5 text-[10px] font-semibold"
                          >
                            {selectedEmployeeId ? r.status : `${r.employeeCode}: ${r.status}`}
                          </div>
                        ))}
                        {dayRecords.length > 2 && (
                          <p className="text-[10px] font-semibold text-indigo-600">
                            +{dayRecords.length - 2} more
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          {selectedCalDay && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 text-xs">
              <p className="tabular-nums font-bold text-slate-900">
                {formatDateDisplay(selectedCalDay)}
              </p>
              {(calendarDays.map.get(selectedCalDay) || []).length === 0 ? (
                <p className="mt-1 text-slate-500">No attendance entries on this date.</p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {(calendarDays.map.get(selectedCalDay) || []).map((r) => (
                    <div
                      key={r._id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 border border-slate-200"
                    >
                      <span className="font-semibold text-slate-800">
                        {r.employeeCode}{' '}
                        {typeof r.employee === 'object' ? `· ${r.employee.fullName}` : ''}
                      </span>
                      <AttendanceBadge status={r.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : records.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No attendance records for this month. Add manually or import a fingerprint CSV/XLSX file.
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Employee</th>
                  <th className="px-4 py-3.5">Check In / Out</th>
                  <th className="px-4 py-3.5">Duration (HH:MM)</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Source</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((rec) => (
                  <tr key={rec._id} className="transition hover:bg-slate-50/80">
                    <td className="tabular-nums px-4 py-3.5 font-semibold text-slate-900">
                      {formatDateDisplay(rec.attendanceDate)}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-indigo-700">{rec.employeeCode}</p>
                      <p className="text-xs text-slate-500">
                        {typeof rec.employee === 'object' ? rec.employee.fullName : ''}
                      </p>
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-slate-700">
                      {rec.checkInTime || '—'} → {rec.checkOutTime || '—'}
                    </td>
                    <td className="tabular-nums px-4 py-3.5 font-semibold text-slate-900">
                      {formatDurationHHMM(rec.totalWorkingHours)}
                    </td>
                    <td className="px-4 py-3.5">
                      <AttendanceBadge status={rec.status} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">{rec.source}</td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(rec)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 lg:hidden">
            {records.map((rec) => (
              <div
                key={rec._id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="tabular-nums text-xs font-bold text-indigo-600">
                      {formatDateDisplay(rec.attendanceDate)} · {rec.employeeCode}
                    </p>
                    <p className="font-bold text-slate-900">
                      {typeof rec.employee === 'object' ? rec.employee.fullName : ''}
                    </p>
                    <p className="tabular-nums mt-1 text-xs text-slate-600">
                      In: {rec.checkInTime || '—'} · Out: {rec.checkOutTime || '—'} · Duration:{' '}
                      {formatDurationHHMM(rec.totalWorkingHours)}
                    </p>
                  </div>
                  <AttendanceBadge status={rec.status} />
                </div>
                <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => openEditModal(rec)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
                  >
                    <Edit2 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(rec)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-50 text-xs font-semibold text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Manual Add / Edit Modal */}
      {modalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="animate-fade-in max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-6">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editing ? 'Edit Attendance' : 'Add Manual Attendance'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ErrorBanner error={formError} className="mb-4" />
            <form onSubmit={handleSaveRecord} className="space-y-3.5">
              {!editing && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Employee <span className="text-red-500">*</span>
                    </label>
                    <select
                      required
                      value={formEmpId}
                      onChange={(e) => setFormEmpId(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    >
                      {employees.map((e) => (
                        <option key={e._id} value={e._id}>
                          {e.employeeId} — {e.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Date (DD/MM/YYYY) <span className="text-red-500">*</span>
                    </label>
                    <DateField required value={formDate} onChange={setFormDate} />
                  </div>
                </>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Check-In Time
                  </label>
                  <input
                    type="time"
                    value={formCheckIn}
                    onChange={(e) => setFormCheckIn(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Check-Out Time
                  </label>
                  <input
                    type="time"
                    value={formCheckOut}
                    onChange={(e) => setFormCheckOut(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Attendance Status <span className="text-red-500">*</span>
                </label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as AttendanceStatus)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Notes
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Optional remark"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  {saving ? 'Saving...' : 'Save Attendance'}
                </button>
              </div>
            </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Import Fingerprint Machine File Modal */}
      {importModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="animate-fade-in max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-6">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                Import Fingerprint Machine Attendance
              </h2>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mb-3 text-xs leading-relaxed text-slate-600">
              Upload a <strong>.csv</strong> or <strong>.xlsx</strong> export from your fingerprint
              machine. Supported columns: <code>employeeId</code> (or <code>biometricId</code>),{' '}
              <code>attendanceDate</code>, <code>checkInTime</code>, <code>checkOutTime</code>,{' '}
              <code>status</code>. Duplicates are automatically skipped.
            </p>

            <button
              type="button"
              onClick={downloadSampleTemplate}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
            >
              <Download className="h-3.5 w-3.5" />
              Download Sample CSV Template
            </button>

            <ErrorBanner error={formError} className="mb-4" />

            {importResult && (
              <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
                <p className="font-bold">Import Completed ({importResult.fileName})</p>
                <p className="mt-1">
                  Total Rows: {importResult.totalRecords} · Imported: {importResult.importedCount} ·
                  Skipped Duplicates: {importResult.skippedDuplicates} · Errors:{' '}
                  {importResult.errorCount}
                </p>
                {importResult.rowErrors.length > 0 && (
                  <ul className="mt-2 list-disc pl-4 text-red-700">
                    {importResult.rowErrors.slice(0, 5).map((errText, i) => (
                      <li key={i}>{errText}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <form onSubmit={handleImportSubmit} className="space-y-4">
              <input
                required
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="block w-full rounded-xl border border-slate-200 p-2.5 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={importing || !importFile}
                  className="min-h-[44px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {importing ? 'Importing...' : 'Upload & Process'}
                </button>
              </div>
            </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* SmartOffice Suite 20.71 (MS Access) Sync Setup Modal */}
      {smartOfficeOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="animate-fade-in max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-6">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600">
                    <Fingerprint className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      SmartOffice Suite 20.71 Sync
                    </h2>
                    <p className="text-xs text-slate-500">
                      Automatic Microsoft Access (.mdb/.accdb) Attendance Connector
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSmartOfficeOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700">Last Automatic Sync</span>
                    <span className="tabular-nums font-bold text-slate-900">
                      {smartOfficeStatus?.lastSyncAt
                        ? formatDateTimeDisplay(smartOfficeStatus.lastSyncAt)
                        : 'Not synced yet'}
                    </span>
                  </div>
                  {smartOfficeStatus?.lastBatch && (
                    <p className="mt-1 text-slate-500">
                      Last batch: Imported {smartOfficeStatus.lastBatch.importedCount} · Updated{' '}
                      {smartOfficeStatus.lastBatch.updatedCount ?? 0} · Skipped{' '}
                      {smartOfficeStatus.lastBatch.skippedDuplicates}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block font-semibold uppercase tracking-wider text-slate-600">
                    API Sync Endpoint
                  </label>
                  <div className="flex gap-2">
                    <input
                      readOnly
                      value={`${resolvedApiUrl}/attendance/smartoffice-sync`}
                      className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-[11px] text-slate-700"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(
                          `${resolvedApiUrl}/attendance/smartoffice-sync`
                        );
                        showToast('Endpoint copied.', 'info');
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 px-3 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold uppercase tracking-wider text-slate-600">
                    Persistent Sync Key (x-sync-key)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      readOnly
                      value={smartOfficeStatus?.syncKey || ''}
                      className="min-h-[44px] w-full flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-700 sm:min-w-[12rem]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!smartOfficeStatus?.syncKey) return;
                        void navigator.clipboard.writeText(smartOfficeStatus.syncKey);
                        showToast('Sync key copied.', 'info');
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 px-3.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </button>
                    <button
                      type="button"
                      disabled={regeneratingKey}
                      onClick={() => void handleRegenerateSyncKey()}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3.5 font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${regeneratingKey ? 'animate-spin' : ''}`} />
                      Rotate Key
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                  <p className="font-bold text-slate-900">
                    1-Click Sync Kit Setup (No manual JSON editing needed)
                  </p>
                  <div className="grid gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        GarmentFlow API URL (reachable from SmartOffice PC)
                      </label>
                      <input
                        type="url"
                        value={bundleApiUrl}
                        onChange={(e) => setBundleApiUrl(e.target.value)}
                        placeholder="http://192.168.1.25:5001/api"
                        className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        SmartOffice .mdb Path (Optional — leave blank to auto-detect)
                      </label>
                      <input
                        type="text"
                        value={bundleMdbPath}
                        onChange={(e) => setBundleMdbPath(e.target.value)}
                        placeholder="e.g. C:\Program Files (x86)\SmartOffice\eTimeTrackLite1.mdb"
                        className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"
                      />
                    </div>
                  </div>
                  <ol className="list-decimal space-y-1 pl-4 text-slate-700">
                    <li>
                      Click <strong>Download Sync Kit (.zip)</strong> below and move it to the
                      SmartOffice Windows PC.
                    </li>
                    <li>
                      Extract the zip into <code>C:\GarmentFlowSync\</code> (all scripts and{' '}
                      <code>config.json</code> are already inside!).
                    </li>
                    <li>
                      Double-click <code>test-connection.bat</code>, then right-click{' '}
                      <code>install-task.bat</code> → <strong>Run as administrator</strong>.
                    </li>
                  </ol>
                </div>

                <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setSmartOfficeOpen(false)}
                    className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSmartOfficeConfig}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-4 w-4" />
                    config.json Only
                  </button>
                  <button
                    type="button"
                    disabled={downloadingBundle}
                    onClick={() => void handleDownloadSmartOfficeBundle()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    <Download className="h-4 w-4" />
                    {downloadingBundle ? 'Preparing Zip...' : 'Download Sync Kit (.zip)'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Attendance Record?"
        message={`Delete attendance for ${deleteTarget?.employeeCode} on ${formatDateDisplay(
          deleteTarget?.attendanceDate
        )}?`}
        confirmLabel="Delete"
        destructive
        loading={saving}
        onConfirm={() => void handleDeleteRecord()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
