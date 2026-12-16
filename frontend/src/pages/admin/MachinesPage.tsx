import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  Cpu,
  Edit2,
  Eye,
  KeyRound,
  Plus,
  Power,
  RefreshCw,
  ScanText,
  Search,
  Trash2,
  UserCog,
  Wrench,
  X,
} from 'lucide-react';
import {
  formatDateDisplay,
  MachineDTO,
  MachineLogDTO,
  MachineShift,
  MachineStatus,
  MachineWorkerDTO,
  UserRole,
} from '@garment/shared';
import { apiRequest } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { DateField } from '../../components/common/DateField';
import { ModalPortal } from '../../components/common/ModalPortal';

type AdminMachineTab = 'logs' | 'machines' | 'workers';

interface LogsSummary {
  todayLogsCount: number;
  todayStitches: number;
  activeMachinesCount: number;
  activeWorkersCount: number;
}

export const MachinesPage: React.FC = () => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<AdminMachineTab>('logs');

  const [machines, setMachines] = useState<MachineDTO[]>([]);
  const [workers, setWorkers] = useState<MachineWorkerDTO[]>([]);
  const [logs, setLogs] = useState<MachineLogDTO[]>([]);
  const [summary, setSummary] = useState<LogsSummary>({
    todayLogsCount: 0,
    todayStitches: 0,
    activeMachinesCount: 0,
    activeWorkersCount: 0,
  });
  const [cloudinaryStatus, setCloudinaryStatus] = useState<{
    configured: boolean;
    cloudName: string;
    folder: string;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  // Filters for Logs tab
  const [filterDate, setFilterDate] = useState('');
  const [filterMachineId, setFilterMachineId] = useState('');
  const [filterWorkerId, setFilterWorkerId] = useState('');
  const [filterShift, setFilterShift] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Machine Add/Edit Modal
  const [machineModalOpen, setMachineModalOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState<MachineDTO | null>(null);
  const [mCode, setMCode] = useState('');
  const [mName, setMName] = useState('');
  const [mModel, setMModel] = useState('DAHAO MATE-A8');
  const [mHeads, setMHeads] = useState('');
  const [mLocation, setMLocation] = useState('');
  const [mStatus, setMStatus] = useState<MachineStatus>('Active');
  const [mNotes, setMNotes] = useState('');
  const [savingMachine, setSavingMachine] = useState(false);
  const [machineFormError, setMachineFormError] = useState<unknown>(null);

  // Worker Add/Edit Modal
  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState<MachineWorkerDTO | null>(null);
  const [wName, setWName] = useState('');
  const [wCode, setWCode] = useState('');
  const [wPhone, setWPhone] = useState('');
  const [wUsername, setWUsername] = useState('');
  const [wPassword, setWPassword] = useState('');
  const [wActive, setWActive] = useState(true);
  const [savingWorker, setSavingWorker] = useState(false);
  const [workerFormError, setWorkerFormError] = useState<unknown>(null);

  // Worker Password Reset Modal
  const [resetWorker, setResetWorker] = useState<MachineWorkerDTO | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  // Full Log Inspector + Data Editor Modal
  const [inspectLog, setInspectLog] = useState<MachineLogDTO | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [editStitches, setEditStitches] = useState('');
  const [editEmbTime, setEditEmbTime] = useState('');
  const [editPowerOn, setEditPowerOn] = useState('');
  const [editStopTime, setEditStopTime] = useState('');
  const [editWorks, setEditWorks] = useState('');
  const [editThreadBreaks, setEditThreadBreaks] = useState('');
  const [editDesign, setEditDesign] = useState('');
  const [editShift, setEditShift] = useState<MachineShift>('Day');
  const [editNotes, setEditNotes] = useState('');
  const [editAdminNotes, setEditAdminNotes] = useState('');
  const [savingLog, setSavingLog] = useState(false);
  const [extractingOcr, setExtractingOcr] = useState(false);

  const loadBaseMeta = useCallback(async () => {
    const [mRes, wRes] = await Promise.all([
      apiRequest<{ machines: MachineDTO[] }>('/machines'),
      apiRequest<{ workers: MachineWorkerDTO[] }>('/machines/workers'),
    ]);
    setMachines(mRes.machines);
    setWorkers(wRes.workers);
  }, []);

  const loadLogs = useCallback(async () => {
    const qs = new URLSearchParams();
    if (filterDate) qs.set('date', filterDate);
    if (filterMachineId) qs.set('machineId', filterMachineId);
    if (filterWorkerId) qs.set('workerId', filterWorkerId);
    if (filterShift) qs.set('shift', filterShift);
    if (searchQuery.trim()) qs.set('search', searchQuery.trim());

    const res = await apiRequest<{
      logs: MachineLogDTO[];
      summary: LogsSummary;
      cloudinaryStatus?: { configured: boolean; cloudName: string; folder: string };
    }>(`/machines/logs?${qs.toString()}`);
    setLogs(res.logs);
    setSummary(res.summary);
    if (res.cloudinaryStatus) setCloudinaryStatus(res.cloudinaryStatus);
  }, [filterDate, filterMachineId, filterWorkerId, filterShift, searchQuery]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await Promise.all([loadBaseMeta(), loadLogs()]);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [loadBaseMeta, loadLogs]);

  useEffect(() => {
    const t = setTimeout(() => void loadAll(), 180);
    return () => clearTimeout(t);
  }, [loadAll]);

  // Machine CRUD handlers
  const openMachineModal = (m?: MachineDTO) => {
    setMachineFormError(null);
    if (m) {
      setEditingMachine(m);
      setMCode(m.machineCode);
      setMName(m.machineName);
      setMModel(m.machineModel || '');
      setMHeads(m.heads ? String(m.heads) : '');
      setMLocation(m.location || '');
      setMStatus(m.status);
      setMNotes(m.notes || '');
    } else {
      setEditingMachine(null);
      setMCode('');
      setMName('');
      setMModel('DAHAO MATE-A8');
      setMHeads('');
      setMLocation('');
      setMStatus('Active');
      setMNotes('');
    }
    setMachineModalOpen(true);
  };

  const handleSaveMachine = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMachine(true);
    setMachineFormError(null);
    try {
      const body = {
        machineCode: mCode.trim().toUpperCase(),
        machineName: mName.trim(),
        machineModel: mModel.trim(),
        heads: mHeads.trim() ? Number(mHeads) : null,
        location: mLocation.trim(),
        status: mStatus,
        notes: mNotes.trim(),
      };
      if (editingMachine) {
        await apiRequest(`/machines/${editingMachine._id}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
        showToast('Machine updated.', 'success');
      } else {
        await apiRequest('/machines', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        showToast('Embroidery machine added.', 'success');
      }
      setMachineModalOpen(false);
      await loadAll();
    } catch (err) {
      setMachineFormError(err);
    } finally {
      setSavingMachine(false);
    }
  };

  const handleDeleteMachine = async (m: MachineDTO) => {
    if (!window.confirm(`Delete machine ${m.machineCode} (${m.machineName})?`)) return;
    try {
      await apiRequest(`/machines/${m._id}`, { method: 'DELETE' });
      showToast('Machine deleted.', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete machine', 'error');
    }
  };

  // Machine Worker CRUD handlers
  const openWorkerModal = (w?: MachineWorkerDTO) => {
    setWorkerFormError(null);
    if (w) {
      setEditingWorker(w);
      setWName(w.fullName);
      setWCode(w.workerCode || '');
      setWPhone(w.phone || '');
      setWUsername(w.username);
      setWPassword('');
      setWActive(w.isActive);
    } else {
      setEditingWorker(null);
      setWName('');
      setWCode('');
      setWPhone('');
      setWUsername('');
      setWPassword('');
      setWActive(true);
    }
    setWorkerModalOpen(true);
  };

  const handleSaveWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWorker(true);
    setWorkerFormError(null);
    try {
      if (editingWorker) {
        await apiRequest(`/machines/workers/${editingWorker._id}`, {
          method: 'PUT',
          body: JSON.stringify({
            fullName: wName.trim(),
            workerCode: wCode.trim(),
            phone: wPhone.trim(),
            username: wUsername.trim(),
            isActive: wActive,
          }),
        });
        showToast('Machine worker updated.', 'success');
      } else {
        await apiRequest('/machines/workers', {
          method: 'POST',
          body: JSON.stringify({
            fullName: wName.trim(),
            workerCode: wCode.trim(),
            phone: wPhone.trim(),
            username: wUsername.trim(),
            password: wPassword,
            isActive: wActive,
          }),
        });
        showToast('Machine worker account created.', 'success');
      }
      setWorkerModalOpen(false);
      await loadAll();
    } catch (err) {
      setWorkerFormError(err);
    } finally {
      setSavingWorker(false);
    }
  };

  const handleToggleWorkerActive = async (w: MachineWorkerDTO) => {
    try {
      await apiRequest(`/machines/workers/${w._id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !w.isActive }),
      });
      showToast(
        `${w.fullName} ${w.isActive ? 'deactivated' : 'activated'}.`,
        'success'
      );
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  const handleResetWorkerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetWorker) return;
    try {
      await apiRequest(`/machines/workers/${resetWorker._id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: resetPasswordVal }),
      });
      showToast(`Password reset for ${resetWorker.fullName}.`, 'success');
      setResetWorker(null);
      setResetPasswordVal('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Password reset failed', 'error');
    }
  };

  // Log Inspector & Editor
  const openInspectModal = async (logId: string) => {
    setInspectLoading(true);
    try {
      const res = await apiRequest<{ log: MachineLogDTO }>(`/machines/logs/${logId}`);
      const full = res.log;
      setInspectLog(full);
      setEditStitches(full.totalStitches != null ? String(full.totalStitches) : '');
      setEditEmbTime(full.embTime || '');
      setEditPowerOn(full.powerOnTime || '');
      setEditStopTime(full.stopTime || '');
      setEditWorks(full.overallWorks != null ? String(full.overallWorks) : '');
      setEditThreadBreaks(full.threadBreaks != null ? String(full.threadBreaks) : '');
      setEditDesign(full.designName || '');
      setEditShift(full.shift);
      setEditNotes(full.notes || '');
      setEditAdminNotes(full.adminNotes || '');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load full log', 'error');
    } finally {
      setInspectLoading(false);
    }
  };

  const handleFetchFromPhoto = async () => {
    if (!inspectLog) return;
    setExtractingOcr(true);
    try {
      const res = await apiRequest<{ log: MachineLogDTO }>(
        `/machines/logs/${inspectLog._id}/extract`,
        { method: 'POST', timeoutMs: 40000 }
      );
      const updated = res.log;
      setInspectLog(updated);
      setEditStitches(updated.totalStitches != null ? String(updated.totalStitches) : '');
      setEditEmbTime(updated.embTime || '');
      setEditPowerOn(updated.powerOnTime || '');
      setEditStopTime(updated.stopTime || '');
      setEditWorks(updated.overallWorks != null ? String(updated.overallWorks) : '');
      setEditThreadBreaks(updated.threadBreaks != null ? String(updated.threadBreaks) : '');
      setEditDesign(updated.designName || '');
      showToast('Fetched monitor details from photo!', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Photo extraction failed', 'error');
    } finally {
      setExtractingOcr(false);
    }
  };

  const handleSaveLogDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectLog) return;
    setSavingLog(true);
    try {
      await apiRequest(`/machines/logs/${inspectLog._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          shift: editShift,
          totalStitches: editStitches.trim() ? Number(editStitches) : null,
          embTime: editEmbTime.trim(),
          powerOnTime: editPowerOn.trim(),
          stopTime: editStopTime.trim(),
          overallWorks: editWorks.trim() ? Number(editWorks) : null,
          threadBreaks: editThreadBreaks.trim() ? Number(editThreadBreaks) : null,
          designName: editDesign.trim(),
          notes: editNotes.trim(),
          adminNotes: editAdminNotes.trim(),
        }),
      });
      showToast('Machine monitor readings saved.', 'success');
      setInspectLog(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save readings', 'error');
    } finally {
      setSavingLog(false);
    }
  };

  const handleDeleteLog = async (log: MachineLogDTO) => {
    if (
      !window.confirm(
        `Delete monitor log from ${log.workerName} for ${log.machineCode} (${formatDateDisplay(
          log.dateKey
        )})?`
      )
    ) {
      return;
    }
    try {
      await apiRequest(`/machines/logs/${log._id}`, { method: 'DELETE' });
      showToast('Monitor log deleted.', 'success');
      if (inspectLog?._id === log._id) setInspectLog(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  // Unused import guard for UserRole type reference
  const _portalRoleRef: UserRole = 'machine_worker';
  void _portalRoleRef;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            Embroidery Machines &amp; Daily Monitor Logs
          </h1>
          <p className="text-xs text-slate-500 sm:text-sm">
            Review daily monitor photos uploaded by machine workers and manage machines &amp; operator logins
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openMachineModal()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50"
          >
            <Plus className="h-4 w-4 text-indigo-600" />
            Add Machine
          </button>
          <button
            type="button"
            onClick={() => openWorkerModal()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Machine Worker
          </button>
        </div>
      </div>

      {/* Cloudinary Photo Storage Banner */}
      {cloudinaryStatus &&
        (!cloudinaryStatus.configured ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            <p className="font-bold text-amber-900">
              Cloudinary Photo Storage Setup Required
            </p>
            <p className="mt-1 leading-relaxed text-amber-800">
              Monitor photos are stored in Cloudinary instead of MongoDB Atlas. Add{' '}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-semibold">
                CLOUDINARY_CLOUD_NAME
              </code>
              ,{' '}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-semibold">
                CLOUDINARY_API_KEY
              </code>
              , and{' '}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-semibold">
                CLOUDINARY_API_SECRET
              </code>{' '}
              in <code className="rounded bg-amber-100 px-1 py-0.5">backend/.env</code> and restart
              the backend server before machine workers upload photos.
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-900">
            <span>
              <strong>Cloudinary CDN Connected</strong> ({cloudinaryStatus.cloudName}) — photos are
              stored in <code className="font-semibold">{cloudinaryStatus.folder}</code>, not
              MongoDB Atlas.
            </span>
          </div>
        ))}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-xs font-semibold text-slate-500">Today&apos;s Uploads</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-slate-900">
            {summary.todayLogsCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Monitor reports submitted today</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-xs font-semibold text-slate-500">Today&apos;s Recorded Stitches</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-indigo-600">
            {summary.todayStitches.toLocaleString()}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Sum of entered stitches today</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-xs font-semibold text-slate-500">Active Machines</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-emerald-600">
            {summary.activeMachinesCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Available for worker selection</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <p className="text-xs font-semibold text-slate-500">Machine Workers</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-slate-900">
            {summary.activeWorkersCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Active Machine Panel accounts</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('logs')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition sm:text-sm ${
            tab === 'logs'
              ? 'bg-[#172554] text-white shadow-xs'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Camera className="h-4 w-4" />
          Monitor Logs ({logs.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('machines')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition sm:text-sm ${
            tab === 'machines'
              ? 'bg-[#172554] text-white shadow-xs'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Cpu className="h-4 w-4" />
          Machines Directory ({machines.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('workers')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition sm:text-sm ${
            tab === 'workers'
              ? 'bg-[#172554] text-white shadow-xs'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <UserCog className="h-4 w-4" />
          Machine Workers ({workers.length})
        </button>
      </div>

      <ErrorBanner error={error} onRetry={loadAll} />

      {/* TAB 1: DAILY MONITOR LOGS */}
      {tab === 'logs' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search machine, worker, design..."
                className="min-h-[42px] w-full rounded-xl border border-slate-200 pl-9 pr-3 text-xs sm:text-sm"
              />
            </div>

            <select
              value={filterMachineId}
              onChange={(e) => setFilterMachineId(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 sm:text-sm"
            >
              <option value="">All Machines</option>
              {machines.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.machineCode} — {m.machineName}
                </option>
              ))}
            </select>

            <select
              value={filterWorkerId}
              onChange={(e) => setFilterWorkerId(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 sm:text-sm"
            >
              <option value="">All Machine Workers</option>
              {workers.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.fullName} {w.workerCode ? `(${w.workerCode})` : ''}
                </option>
              ))}
            </select>

            <select
              value={filterShift}
              onChange={(e) => setFilterShift(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 sm:text-sm"
            >
              <option value="">All Shifts</option>
              <option value="Day">Day Shift</option>
              <option value="Night">Night Shift</option>
              <option value="Full Day">Full Day</option>
            </select>

            <div className="flex items-center gap-2">
              <div className="flex-1">
                <DateField
                  value={filterDate}
                  onChange={setFilterDate}
                  autoCaptureToday={false}
                  placeholder="Filter date (DD/MM/YYYY)"
                />
              </div>
              {(filterDate || filterMachineId || filterWorkerId || filterShift || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterDate('');
                    setFilterMachineId('');
                    setFilterWorkerId('');
                    setFilterShift('');
                    setSearchQuery('');
                  }}
                  title="Clear filters"
                  aria-label="Clear filters"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={loadAll}
                title="Refresh"
                aria-label="Refresh machines"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {loading && logs.length === 0 ? (
            <LoadingState label="Loading machine monitor logs..." />
          ) : logs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Camera className="mx-auto mb-2 h-8 w-8 text-slate-400" />
              <p className="text-sm font-semibold text-slate-700">No machine monitor photos found.</p>
              <p className="mt-1 text-xs text-slate-500">
                Machine workers can log into the Machine Panel and upload daily photos of their machine monitors.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Date &amp; Shift</th>
                      <th className="px-4 py-3">Machine</th>
                      <th className="px-4 py-3">Machine Worker</th>
                      <th className="px-4 py-3">Monitor Readings</th>
                      <th className="px-4 py-3">Monitor Photos</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((log) => (
                      <tr key={log._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 align-top">
                          <p className="tabular-nums font-bold text-slate-900">
                            {formatDateDisplay(log.dateKey)}
                          </p>
                          <span
                            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              log.shift === 'Night'
                                ? 'bg-indigo-100 text-indigo-800'
                                : log.shift === 'Full Day'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {log.shift} Shift
                          </span>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <span className="rounded-md bg-[#172554] px-2 py-0.5 text-xs font-bold text-white">
                            {log.machineCode}
                          </span>
                          <p className="mt-1 font-semibold text-slate-900">{log.machineName}</p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <p className="font-semibold text-slate-900">{log.workerName}</p>
                          <p className="text-xs text-slate-500">
                            @{log.workerUsername}
                            {log.workerCode ? ` · ${log.workerCode}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 align-top text-xs text-slate-700">
                          <div className="space-y-0.5">
                            {log.totalStitches != null && (
                              <p className="tabular-nums font-semibold text-indigo-700">
                                Stitches: {log.totalStitches.toLocaleString()}
                              </p>
                            )}
                            {log.embTime && (
                              <p className="tabular-nums">Emb Time: {log.embTime}</p>
                            )}
                            {log.designName && <p>Design: {log.designName}</p>}
                            {(log.overallWorks != null || log.threadBreaks != null) && (
                              <p className="tabular-nums text-slate-500">
                                Works: {log.overallWorks ?? '—'} · T.B.: {log.threadBreaks ?? '—'}
                              </p>
                            )}
                            {log.totalStitches == null &&
                              !log.embTime &&
                              !log.designName &&
                              log.overallWorks == null &&
                              log.threadBreaks == null && (
                                <span className="italic text-slate-400">
                                  Photo only — click Inspect to enter
                                </span>
                              )}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="flex gap-1.5">
                            {log.photos.map((p, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => void openInspectModal(log._id)}
                                className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 transition hover:ring-2 hover:ring-indigo-500"
                              >
                                <img
                                  src={p.thumbnailUrl || p.imageUrl || p.thumbnailDataUrl || p.dataUrl}
                                  alt={p.label || `Photo ${idx + 1}`}
                                  className="h-14 w-20 object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right align-top">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void openInspectModal(log._id)}
                              disabled={inspectLoading}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Inspect
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteLog(log)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              title="Delete log"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {logs.map((log) => (
                  <div
                    key={log._id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-[#172554] px-2 py-0.5 text-xs font-bold text-white">
                            {log.machineCode}
                          </span>
                          <span className="text-sm font-bold text-slate-900">
                            {log.machineName}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-medium text-slate-700">
                          Worker: <strong>{log.workerName}</strong>{' '}
                          {log.workerCode ? `(${log.workerCode})` : ''}
                        </p>
                        <p className="tabular-nums mt-0.5 text-xs text-slate-500">
                          {formatDateDisplay(log.dateKey)} · {log.shift} Shift
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void openInspectModal(log._id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </button>
                    </div>

                    {(log.totalStitches != null || log.embTime || log.designName) && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs">
                        {log.totalStitches != null && (
                          <span className="tabular-nums rounded-lg bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                            {log.totalStitches.toLocaleString()} stitches
                          </span>
                        )}
                        {log.embTime && (
                          <span className="tabular-nums rounded-lg bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                            Emb: {log.embTime}
                          </span>
                        )}
                        {log.designName && (
                          <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                            {log.designName}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-3 flex gap-2">
                      {log.photos.map((p, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => void openInspectModal(log._id)}
                          className="overflow-hidden rounded-xl border border-slate-200"
                        >
                          <img
                            src={p.thumbnailUrl || p.imageUrl || p.thumbnailDataUrl || p.dataUrl}
                            alt={p.label || `Photo ${idx + 1}`}
                            className="h-24 w-32 object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: MACHINES DIRECTORY */}
      {tab === 'machines' && (
        <div className="space-y-4">
          {machines.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Cpu className="mx-auto mb-2 h-8 w-8 text-slate-400" />
              <p className="text-sm font-semibold text-slate-700">No embroidery machines added yet.</p>
              <button
                type="button"
                onClick={() => openMachineModal()}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                Add First Machine
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {machines.map((m) => (
                <div
                  key={m._id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-card"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-[#172554] px-2.5 py-0.5 text-xs font-bold text-white">
                            {m.machineCode}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              m.status === 'Active'
                                ? 'bg-emerald-100 text-emerald-700'
                                : m.status === 'Maintenance'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {m.status}
                          </span>
                        </div>
                        <h3 className="mt-2 text-base font-bold text-slate-900">{m.machineName}</h3>
                        <p className="text-xs text-slate-500">
                          {[m.machineModel, m.heads ? `${m.heads} Heads` : '', m.location]
                            .filter(Boolean)
                            .join(' · ') || 'Embroidery Machine'}
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openMachineModal(m)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                          title="Edit machine"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteMachine(m)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete machine"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Associated Workers derived from logs */}
                    <div className="mt-4 border-t border-slate-100 pt-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Associated Machine Workers ({m.recentWorkers?.length || 0})
                      </p>
                      {!m.recentWorkers || m.recentWorkers.length === 0 ? (
                        <p className="mt-1 text-xs italic text-slate-400">
                          No worker logs recorded yet
                        </p>
                      ) : (
                        <div className="mt-2 space-y-1.5">
                          {m.recentWorkers.map((rw) => (
                            <div
                              key={rw.workerId}
                              className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
                            >
                              <span className="font-semibold text-slate-800">
                                {rw.workerName}
                                {rw.workerCode ? ` (${rw.workerCode})` : ''}
                              </span>
                              <span className="tabular-nums text-[11px] text-slate-500">
                                {formatDateDisplay(rw.lastLogDate)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                    <span className="tabular-nums font-semibold text-slate-600">
                      {m.totalLogsCount || 0} report(s)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterMachineId(m._id);
                        setTab('logs');
                      }}
                      className="font-semibold text-indigo-600 hover:underline"
                    >
                      View Machine Logs →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MACHINE WORKERS ACCOUNTS */}
      {tab === 'workers' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-900">
            Machine Worker accounts log into the separate <strong>Machine</strong> portal on the
            login screen and are kept independent from Employee Attendance records.
          </div>

          {workers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <UserCog className="mx-auto mb-2 h-8 w-8 text-slate-400" />
              <p className="text-sm font-semibold text-slate-700">No Machine Workers created yet.</p>
              <button
                type="button"
                onClick={() => openWorkerModal()}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                Create Machine Worker
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {workers.map((w) => (
                <div
                  key={w._id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">{w.fullName}</h3>
                        {w.workerCode && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                            {w.workerCode}
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            w.isActive
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {w.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        @{w.username}
                        {w.phone ? ` · ${w.phone}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openWorkerModal(w)}
                        title="Edit worker"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetWorker(w);
                          setResetPasswordVal('');
                        }}
                        title="Reset password"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600"
                      >
                        <KeyRound className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleWorkerActive(w)}
                        title={w.isActive ? 'Deactivate' : 'Activate'}
                        className={`rounded-lg p-1.5 ${
                          w.isActive
                            ? 'text-emerald-600 hover:bg-red-50 hover:text-red-600'
                            : 'text-red-600 hover:bg-emerald-50 hover:text-emerald-600'
                        }`}
                      >
                        <Power className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Machines Operated
                    </p>
                    {!w.recentMachines || w.recentMachines.length === 0 ? (
                      <p className="mt-1 text-xs italic text-slate-400">No uploads yet</p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {w.recentMachines.map((rm) => (
                          <span
                            key={rm.machineId}
                            className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700"
                          >
                            {rm.machineCode} ({formatDateDisplay(rm.lastLogDate)})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="tabular-nums font-medium text-slate-500">
                      Total uploads: {w.totalLogsCount || 0}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterWorkerId(w._id);
                        setTab('logs');
                      }}
                      className="font-semibold text-indigo-600 hover:underline"
                    >
                      View Worker Uploads →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ADD / EDIT MACHINE MODAL */}
      {machineModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-6">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                  <Wrench className="h-5 w-5 text-indigo-600" />
                  {editingMachine ? 'Edit Embroidery Machine' : 'Add Embroidery Machine'}
                </h2>
                <button
                  type="button"
                  onClick={() => setMachineModalOpen(false)}
                  aria-label="Close modal"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <ErrorBanner error={machineFormError} className="mb-4" />

              <form onSubmit={handleSaveMachine} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                      Machine Code <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      value={mCode}
                      onChange={(e) => setMCode(e.target.value)}
                      placeholder="e.g. M-01"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                      Machine Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      value={mName}
                      onChange={(e) => setMName(e.target.value)}
                      placeholder="e.g. Jiwa Embroidery 01"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                      Monitor / Model
                    </label>
                    <input
                      value={mModel}
                      onChange={(e) => setMModel(e.target.value)}
                      placeholder="e.g. DAHAO MATE-A8"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                      Heads
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={mHeads}
                      onChange={(e) => setMHeads(e.target.value)}
                      placeholder="e.g. 12"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                      Floor / Location
                    </label>
                    <input
                      value={mLocation}
                      onChange={(e) => setMLocation(e.target.value)}
                      placeholder="e.g. Ground Floor Hall"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                      Status
                    </label>
                    <select
                      value={mStatus}
                      onChange={(e) => setMStatus(e.target.value as MachineStatus)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    >
                      <option value="Active">Active</option>
                      <option value="Maintenance">Maintenance</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                    Notes
                  </label>
                  <input
                    value={mNotes}
                    onChange={(e) => setMNotes(e.target.value)}
                    placeholder="Optional machine notes"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setMachineModalOpen(false)}
                    className="min-h-[42px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingMachine}
                    className="min-h-[42px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {savingMachine ? 'Saving...' : 'Save Machine'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ADD / EDIT MACHINE WORKER MODAL */}
      {workerModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-6">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                  <UserCog className="h-5 w-5 text-indigo-600" />
                  {editingWorker ? 'Edit Machine Worker' : 'Create Machine Worker Account'}
                </h2>
                <button
                  type="button"
                  onClick={() => setWorkerModalOpen(false)}
                  aria-label="Close modal"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <ErrorBanner error={workerFormError} className="mb-4" />

              <form onSubmit={handleSaveWorker} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                      Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      value={wName}
                      onChange={(e) => setWName(e.target.value)}
                      placeholder="e.g. Sureshbhai"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                      Worker Code (Optional)
                    </label>
                    <input
                      value={wCode}
                      onChange={(e) => setWCode(e.target.value)}
                      placeholder="e.g. MW-01"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm uppercase"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                      Username <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      value={wUsername}
                      onChange={(e) => setWUsername(e.target.value)}
                      placeholder="e.g. suresh_machine"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                      Phone Number
                    </label>
                    <input
                      value={wPhone}
                      onChange={(e) => setWPhone(e.target.value)}
                      placeholder="Optional mobile number"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                    />
                  </div>
                </div>

                {!editingWorker && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                      Login Password <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={wPassword}
                      onChange={(e) => setWPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                    />
                  </div>
                )}

                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={wActive}
                    onChange={(e) => setWActive(e.target.checked)}
                    className="h-4 w-4 rounded text-indigo-600"
                  />
                  Account Active (can log in to Machine Worker Panel)
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setWorkerModalOpen(false)}
                    className="min-h-[42px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingWorker}
                    className="min-h-[42px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {savingWorker ? 'Saving...' : 'Save Account'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* RESET WORKER PASSWORD MODAL */}
      {resetWorker && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
            <div className="w-full max-w-sm rounded-t-3xl bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-6">
              <h3 className="text-base font-bold text-slate-900">
                Reset Password — {resetWorker.fullName}
              </h3>
              <form onSubmit={handleResetWorkerPassword} className="mt-4 space-y-4">
                <input
                  required
                  type="password"
                  minLength={6}
                  value={resetPasswordVal}
                  onChange={(e) => setResetPasswordVal(e.target.value)}
                  placeholder="Enter new password (min 6 chars)"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setResetWorker(null)}
                    className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white"
                  >
                    Update Password
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* INSPECT PHOTO & EDIT READINGS MODAL */}
      {inspectLog && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#172554] px-2 py-0.5 text-xs font-bold text-white">
                      {inspectLog.machineCode}
                    </span>
                    <h3 className="text-base font-bold text-slate-900">
                      {inspectLog.machineName}
                    </h3>
                    <span className="text-xs font-semibold text-indigo-600">
                      Worker: {inspectLog.workerName}
                    </span>
                  </div>
                  <p className="tabular-nums mt-0.5 text-xs text-slate-500">
                    Date: {formatDateDisplay(inspectLog.dateKey)} · {inspectLog.shift} Shift
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setInspectLog(null)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5">
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Photos Viewer */}
                  <div className="space-y-4 lg:col-span-7">
                    {inspectLog.photos.map((p, idx) => (
                      <div
                        key={idx}
                        className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950"
                      >
                        <div className="flex items-center justify-between bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white">
                          <span>{p.label || `Monitor Photo ${idx + 1}`}</span>
                          <span className="text-slate-400">
                            {Math.round(p.sizeBytes / 1024)} KB
                          </span>
                        </div>
                        <img
                          src={p.imageUrl || p.dataUrl || p.thumbnailUrl || p.thumbnailDataUrl}
                          alt={p.label || `Monitor Photo ${idx + 1}`}
                          className="max-h-[58vh] w-full bg-black object-contain"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Admin Verification / Readings Editor */}
                  <div className="space-y-4 lg:col-span-5">
                    {/* Auto Fetch From Photo Banner */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-indigo-950">
                          Auto-Read Monitor Photo
                        </p>
                        <p className="text-[11px] text-indigo-700">
                          {inspectLog.extractedData?.monitorModel
                            ? `Detected: ${inspectLog.extractedData.monitorModel}`
                            : 'Extract stitches, time, works & design from photo'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleFetchFromPhoto()}
                        disabled={extractingOcr}
                        className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
                      >
                        <ScanText className={`h-3.5 w-3.5 ${extractingOcr ? 'animate-pulse' : ''}`} />
                        {extractingOcr ? 'Reading...' : 'Fetch Details from Photo'}
                      </button>
                    </div>

                    <form onSubmit={handleSaveLogDetails} className="space-y-3.5">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-700">
                        Verify / Update Monitor Data
                      </h4>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Shift
                          </label>
                          <select
                            value={editShift}
                            onChange={(e) => setEditShift(e.target.value as MachineShift)}
                            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"
                          >
                            <option value="Day">Day Shift</option>
                            <option value="Night">Night Shift</option>
                            <option value="Full Day">Full Day</option>
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Total Stitches
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editStitches}
                            onChange={(e) => setEditStitches(e.target.value)}
                            placeholder="e.g. 208079"
                            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Emb Time
                          </label>
                          <input
                            value={editEmbTime}
                            onChange={(e) => setEditEmbTime(e.target.value)}
                            placeholder="03:14:13"
                            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Design Name / No.
                          </label>
                          <input
                            value={editDesign}
                            onChange={(e) => setEditDesign(e.target.value)}
                            placeholder="1059- PLAZ"
                            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Overall Works
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editWorks}
                            onChange={(e) => setEditWorks(e.target.value)}
                            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Thread Breaks (T.B.)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editThreadBreaks}
                            onChange={(e) => setEditThreadBreaks(e.target.value)}
                            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Power On Time
                          </label>
                          <input
                            value={editPowerOn}
                            onChange={(e) => setEditPowerOn(e.target.value)}
                            placeholder="19:00:43"
                            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Stop Time
                          </label>
                          <input
                            value={editStopTime}
                            onChange={(e) => setEditStopTime(e.target.value)}
                            placeholder="15:46:30"
                            className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs"
                          />
                        </div>
                      </div>

                      <div className="mt-3">
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Worker Notes
                        </label>
                        <textarea
                          rows={2}
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs"
                        />
                      </div>

                      <div className="mt-3">
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Admin Notes
                        </label>
                        <textarea
                          rows={2}
                          value={editAdminNotes}
                          onChange={(e) => setEditAdminNotes(e.target.value)}
                          placeholder="Supervisor notes, verification status..."
                          className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs"
                        />
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDeleteLog(inspectLog)}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3.5 text-xs font-semibold text-red-600 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>

                        <button
                          type="submit"
                          disabled={savingLog}
                          className="min-h-[44px] rounded-xl bg-indigo-600 px-5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                        >
                          {savingLog ? 'Saving...' : 'Save Monitor Data'}
                        </button>
                      </div>
                    </div>
                  </form>

                  {/* Extracted DAHAO Tables & Details */}
                  {inspectLog.extractedData &&
                    ((inspectLog.extractedData.designs &&
                      inspectLog.extractedData.designs.length > 0) ||
                      (inspectLog.extractedData.stitchRecords &&
                        inspectLog.extractedData.stitchRecords.length > 0) ||
                      inspectLog.extractedData.rawText) && (
                      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                            Extracted From Monitor Photo
                          </h4>
                          {inspectLog.extractedData.screenDateTime && (
                            <span className="tabular-nums rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              Screen: {inspectLog.extractedData.screenDateTime}
                            </span>
                          )}
                        </div>

                        {(inspectLog.extractedData.meanTimeOfTB ||
                          inspectLog.extractedData.estimateFinishTime) && (
                          <div className="flex flex-wrap gap-2 text-[11px] text-slate-600">
                            {inspectLog.extractedData.meanTimeOfTB && (
                              <span className="rounded-lg bg-slate-50 px-2 py-1">
                                Mean Time of T.B.:{' '}
                                <strong>{inspectLog.extractedData.meanTimeOfTB}</strong>
                              </span>
                            )}
                            {inspectLog.extractedData.estimateFinishTime && (
                              <span className="rounded-lg bg-slate-50 px-2 py-1">
                                Est. Finish:{' '}
                                <strong>{inspectLog.extractedData.estimateFinishTime}</strong>
                              </span>
                            )}
                          </div>
                        )}

                        {inspectLog.extractedData.designs &&
                          inspectLog.extractedData.designs.length > 0 && (
                            <div className="overflow-x-auto rounded-xl border border-slate-200">
                              <table className="w-full text-left text-[11px]">
                                <thead className="bg-slate-50 font-bold text-slate-600">
                                  <tr>
                                    <th className="px-2.5 py-1.5">Design</th>
                                    <th className="px-2.5 py-1.5">Name</th>
                                    <th className="px-2.5 py-1.5">Stitches</th>
                                    <th className="px-2.5 py-1.5">Total Time</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {inspectLog.extractedData.designs.map((d, i) => (
                                    <tr key={i}>
                                      <td className="px-2.5 py-1.5 font-semibold">
                                        {d.design || '—'}
                                      </td>
                                      <td className="px-2.5 py-1.5">{d.name || '—'}</td>
                                      <td className="tabular-nums px-2.5 py-1.5">
                                        {d.stitchNum != null ? d.stitchNum.toLocaleString() : '—'}
                                      </td>
                                      <td className="tabular-nums px-2.5 py-1.5">
                                        {d.totalTime || '—'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}

                        {inspectLog.extractedData.stitchRecords &&
                          inspectLog.extractedData.stitchRecords.length > 0 && (
                            <div className="overflow-x-auto rounded-xl border border-slate-200">
                              <table className="w-full text-left text-[11px]">
                                <thead className="bg-slate-50 font-bold text-slate-600">
                                  <tr>
                                    <th className="px-2.5 py-1.5">Record Time</th>
                                    <th className="px-2.5 py-1.5 text-right">Record Stitches</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {inspectLog.extractedData.stitchRecords.map((sr, i) => (
                                    <tr key={i}>
                                      <td className="tabular-nums px-2.5 py-1.5 font-medium text-slate-700">
                                        {sr.recordTime}
                                      </td>
                                      <td className="tabular-nums px-2.5 py-1.5 text-right font-bold text-indigo-700">
                                        {sr.recordStitches.toLocaleString()}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}

                        {inspectLog.extractedData.rawText && (
                          <details className="text-[11px] text-slate-500">
                            <summary className="cursor-pointer font-semibold text-slate-600 hover:text-indigo-600">
                              View Raw OCR Text ({inspectLog.extractedData.ocrEngine || 'ocr'})
                            </summary>
                            <pre className="mt-2 max-h-40 overflow-auto rounded-xl bg-slate-900 p-2.5 text-[10px] text-slate-200">
                              {inspectLog.extractedData.rawText}
                            </pre>
                          </details>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
