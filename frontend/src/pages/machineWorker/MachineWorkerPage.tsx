import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Cpu,
  ImagePlus,
  Moon,
  RefreshCw,
  ScanText,
  Sun,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  formatDateDisplay,
  getLocalTodayISO,
  MachineDTO,
  MachineLogDTO,
  MachineShift,
} from '@garment/shared';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { MachineWorkerLayout } from '../../components/layout/MachineWorkerLayout';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { DateField } from '../../components/common/DateField';
import { ModalPortal } from '../../components/common/ModalPortal';
import { PreparedImagePayload, prepareMonitorPhoto } from '../../utils/imageUpload';

interface PhotoSlotState {
  label: string;
  prepared: PreparedImagePayload | null;
  processing: boolean;
}

export const MachineWorkerPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [machines, setMachines] = useState<MachineDTO[]>([]);
  const [logs, setLogs] = useState<MachineLogDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  // Upload form state
  const [machineId, setMachineId] = useState('');
  const [logDate, setLogDate] = useState(() => getLocalTodayISO());
  const [shift, setShift] = useState<MachineShift>('Day');

  const [photo1, setPhoto1] = useState<PhotoSlotState>({
    label: 'Machine Stats Screen',
    prepared: null,
    processing: false,
  });
  const [photo2, setPhoto2] = useState<PhotoSlotState>({
    label: 'Record Stitchs Log',
    prepared: null,
    processing: false,
  });

  const [showOptionalFields, setShowOptionalFields] = useState(true);
  const [totalStitches, setTotalStitches] = useState('');
  const [embTime, setEmbTime] = useState('');
  const [powerOnTime, setPowerOnTime] = useState('');
  const [stopTime, setStopTime] = useState('');
  const [overallWorks, setOverallWorks] = useState('');
  const [threadBreaks, setThreadBreaks] = useState('');
  const [designName, setDesignName] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [extractingPreview, setExtractingPreview] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);

  // Full photo preview modal
  const [detailLog, setDetailLog] = useState<MachineLogDTO | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [storageConfigured, setStorageConfigured] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [machinesRes, logsRes] = await Promise.all([
        apiRequest<{
          machines: MachineDTO[];
          cloudinaryStatus?: { configured: boolean };
        }>('/machines/worker/machines'),
        apiRequest<{ logs: MachineLogDTO[] }>('/machines/worker/my-logs'),
      ]);
      setMachines(machinesRes.machines);
      if (machinesRes.cloudinaryStatus !== undefined) {
        setStorageConfigured(machinesRes.cloudinaryStatus.configured);
      }
      setLogs(logsRes.logs);
      setMachineId((prev) => {
        if (prev && machinesRes.machines.some((m) => m._id === prev)) return prev;
        return machinesRes.machines[0]?._id || '';
      });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePhotoChange = async (
    slot: 1 | 2,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const setter = slot === 1 ? setPhoto1 : setPhoto2;
    setter((prev) => ({ ...prev, processing: true }));
    setFormError(null);
    try {
      const prepared = await prepareMonitorPhoto(file);
      setter((prev) => ({ ...prev, prepared, processing: false }));
    } catch (err) {
      setter((prev) => ({ ...prev, processing: false }));
      showToast(err instanceof Error ? err.message : 'Failed to process photo', 'error');
    }
  };

  const handleAutoReadPhoto = async () => {
    const photosPayload = [photo1, photo2]
      .filter((slot) => Boolean(slot.prepared))
      .map((slot) => ({
        label: slot.label,
        mimeType: slot.prepared!.mimeType,
        sizeBytes: slot.prepared!.sizeBytes,
        dataUrl: slot.prepared!.dataUrl,
        thumbnailDataUrl: slot.prepared!.thumbnailDataUrl,
      }));
    if (photosPayload.length === 0) {
      showToast('Please select at least 1 monitor photo first.', 'info');
      return;
    }

    setExtractingPreview(true);
    try {
      const res = await apiRequest<{
        extracted: {
          totalStitches: number | null;
          embTime: string;
          powerOnTime: string;
          stopTime: string;
          overallWorks: number | null;
          threadBreaks: number | null;
          designName: string;
        };
      }>('/machines/worker/extract-preview', {
        method: 'POST',
        body: JSON.stringify({ logDate, photos: photosPayload }),
        timeoutMs: 40000,
      });

      const ex = res.extracted;
      if (ex.totalStitches != null) setTotalStitches(String(ex.totalStitches));
      if (ex.embTime) setEmbTime(ex.embTime);
      if (ex.powerOnTime) setPowerOnTime(ex.powerOnTime);
      if (ex.stopTime) setStopTime(ex.stopTime);
      if (ex.overallWorks != null) setOverallWorks(String(ex.overallWorks));
      if (ex.threadBreaks != null) setThreadBreaks(String(ex.threadBreaks));
      if (ex.designName) setDesignName(ex.designName);
      setShowOptionalFields(true);
      showToast('Monitor details fetched from photo!', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to read details from photo',
        'error'
      );
    } finally {
      setExtractingPreview(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!machineId) {
      setFormError(new Error('Please select a machine first.'));
      return;
    }
    if (!photo1.prepared && !photo2.prepared) {
      setFormError(new Error('Please capture or upload at least 1 machine monitor photo.'));
      return;
    }

    const photosPayload = [photo1, photo2]
      .filter((slot) => Boolean(slot.prepared))
      .map((slot) => ({
        label: slot.label,
        mimeType: slot.prepared!.mimeType,
        sizeBytes: slot.prepared!.sizeBytes,
        dataUrl: slot.prepared!.dataUrl,
        thumbnailDataUrl: slot.prepared!.thumbnailDataUrl,
      }));

    setSubmitting(true);
    try {
      await apiRequest('/machines/worker/logs', {
        method: 'POST',
        body: JSON.stringify({
          machineId,
          logDate,
          shift,
          photos: photosPayload,
          totalStitches: totalStitches.trim() ? Number(totalStitches) : null,
          embTime: embTime.trim(),
          powerOnTime: powerOnTime.trim(),
          stopTime: stopTime.trim(),
          overallWorks: overallWorks.trim() ? Number(overallWorks) : null,
          threadBreaks: threadBreaks.trim() ? Number(threadBreaks) : null,
          designName: designName.trim(),
          notes: notes.trim(),
        }),
      });

      showToast('Machine monitor photo uploaded successfully!', 'success');
      setPhoto1((prev) => ({ ...prev, prepared: null }));
      setPhoto2((prev) => ({ ...prev, prepared: null }));
      setTotalStitches('');
      setEmbTime('');
      setPowerOnTime('');
      setStopTime('');
      setOverallWorks('');
      setThreadBreaks('');
      setDesignName('');
      setNotes('');
      await loadData();
    } catch (err) {
      setFormError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const openLogDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await apiRequest<{ log: MachineLogDTO }>(`/machines/worker/logs/${id}`);
      setDetailLog(res.log);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load full photos.', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDeleteLog = async (log: MachineLogDTO) => {
    if (
      !window.confirm(
        `Delete your monitor report for ${log.machineCode} on ${formatDateDisplay(log.dateKey)} (${log.shift})?`
      )
    ) {
      return;
    }
    try {
      await apiRequest(`/machines/worker/logs/${log._id}`, { method: 'DELETE' });
      showToast('Report removed.', 'success');
      if (detailLog?._id === log._id) setDetailLog(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const todayKey = getLocalTodayISO();
  const todayUploads = logs.filter((l) => l.dateKey === todayKey).length;

  return (
    <MachineWorkerLayout>
      <div className="space-y-5">
        {/* Welcome / Worker Status Header */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#172554] text-white shadow-xs">
                <Cpu className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold text-slate-900 sm:text-xl">
                  {user?.fullName}
                </h1>
                <p className="text-xs font-medium text-slate-600 sm:text-sm">
                  {user?.workerCode ? (
                    <>
                      Worker ID:{' '}
                      <span className="font-bold text-indigo-600">{user.workerCode}</span> ·{' '}
                    </>
                  ) : null}
                  @{user?.username} · Machine Operator
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700">
                Today: {formatDateDisplay(todayKey)} · {todayUploads} upload(s)
              </div>
              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>
        </div>

        {!storageConfigured && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
            <strong>Cloudinary photo storage is not configured yet.</strong> Please ask your
            administrator to configure Cloudinary keys before uploading monitor photos.
          </div>
        )}

        <ErrorBanner error={error} onRetry={loadData} />

        {loading && machines.length === 0 ? (
          <LoadingState label="Loading factory machines..." />
        ) : (
          <>
            {/* Daily Monitor Photo Submission Card */}
            <form
              onSubmit={handleSubmit}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-6"
            >
              <div className="mb-4 border-b border-slate-100 pb-3">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 sm:text-lg">
                  <Camera className="h-5 w-5 text-indigo-600" />
                  Submit Daily Machine Monitor Photo
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Select your embroidery machine, snap or choose the DAHAO monitor photo(s), and submit.
                </p>
              </div>

              <ErrorBanner error={formError} className="mb-4" />

              {machines.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-5 text-center">
                  <p className="text-sm font-semibold text-amber-900">
                    No active machines found yet.
                  </p>
                  <p className="mt-1 text-xs text-amber-700">
                    Please ask your Administrator to add embroidery machines under Admin → Machines.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Step 1: Choose Machine */}
                  <div>
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                      1. Select Embroidery Machine <span className="text-red-500">*</span>
                    </label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                      {machines.map((m) => {
                        const selected = machineId === m._id;
                        return (
                          <button
                            key={m._id}
                            type="button"
                            onClick={() => setMachineId(m._id)}
                            className={`flex min-h-[60px] items-center justify-between gap-2 rounded-xl border p-3 text-left transition active:scale-[0.99] ${
                              selected
                                ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/20'
                                : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                                    selected
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {m.machineCode}
                                </span>
                                {m.status === 'Maintenance' && (
                                  <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                    Maintenance
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                                {m.machineName}
                              </p>
                              {(m.machineModel || m.location) && (
                                <p className="truncate text-[11px] text-slate-500">
                                  {[m.machineModel, m.location].filter(Boolean).join(' · ')}
                                </p>
                              )}
                            </div>
                            {selected && (
                              <CheckCircle2 className="h-5 w-5 shrink-0 text-indigo-600" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 2: Date & Shift */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                        2. Report Date (DD/MM/YYYY) <span className="text-red-500">*</span>
                      </label>
                      <DateField
                        required
                        value={logDate}
                        onChange={setLogDate}
                        autoCaptureToday
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                        Shift <span className="text-red-500">*</span>
                      </label>
                      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
                        {(['Day', 'Night', 'Full Day'] as MachineShift[]).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setShift(s)}
                            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition ${
                              shift === s
                                ? 'bg-[#172554] text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {s === 'Day' ? (
                              <Sun className="h-3.5 w-3.5" />
                            ) : s === 'Night' ? (
                              <Moon className="h-3.5 w-3.5" />
                            ) : (
                              <Clock className="h-3.5 w-3.5" />
                            )}
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Step 3: Monitor Photos (1–2 photos per shift) */}
                  <div>
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                      3. Machine Monitor Photos (1–2 Photos) <span className="text-red-500">*</span>
                    </label>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {/* Photo Slot 1 */}
                      <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800">
                            Photo 1: Machine Stats Screen <span className="text-red-500">*</span>
                          </span>
                          {photo1.prepared && (
                            <button
                              type="button"
                              onClick={() => setPhoto1((prev) => ({ ...prev, prepared: null }))}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-100"
                            >
                              <X className="h-3 w-3" />
                              Remove
                            </button>
                          )}
                        </div>

                        {photo1.prepared ? (
                          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                            <img
                              src={photo1.prepared.thumbnailDataUrl}
                              alt="Monitor stats preview"
                              className="h-44 w-full object-cover"
                            />
                            <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-slate-500">
                              <span>Ready ({Math.round(photo1.prepared.sizeBytes / 1024)} KB)</span>
                              <label className="cursor-pointer font-semibold text-indigo-600 hover:underline">
                                Replace
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => handlePhotoChange(1, e)}
                                />
                              </label>
                            </div>
                          </div>
                        ) : (
                          <label className="flex min-h-[150px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-indigo-200 bg-white p-4 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
                            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                              <Camera className="h-6 w-6" />
                            </div>
                            <div>
                              <p className="text-xs font-bold text-slate-800">
                                {photo1.processing ? 'Compressing photo...' : 'Tap to Take or Choose Photo 1'}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                Main screen (Emb Time, TotalSTI, Works, T.B.)
                              </p>
                            </div>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={photo1.processing}
                              onChange={(e) => handlePhotoChange(1, e)}
                            />
                          </label>
                        )}
                      </div>

                      {/* Photo Slot 2 (Optional) */}
                      <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800">
                            Photo 2: Stitch Log Screen (Optional)
                          </span>
                          {photo2.prepared && (
                            <button
                              type="button"
                              onClick={() => setPhoto2((prev) => ({ ...prev, prepared: null }))}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-100"
                            >
                              <X className="h-3 w-3" />
                              Remove
                            </button>
                          )}
                        </div>

                        {photo2.prepared ? (
                          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                            <img
                              src={photo2.prepared.thumbnailDataUrl}
                              alt="Stitch log preview"
                              className="h-44 w-full object-cover"
                            />
                            <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-slate-500">
                              <span>Ready ({Math.round(photo2.prepared.sizeBytes / 1024)} KB)</span>
                              <label className="cursor-pointer font-semibold text-indigo-600 hover:underline">
                                Replace
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => handlePhotoChange(2, e)}
                                />
                              </label>
                            </div>
                          </div>
                        ) : (
                          <label className="flex min-h-[150px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white p-4 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
                            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                              <ImagePlus className="h-6 w-6" />
                            </div>
                            <div>
                              <p className="text-xs font-bold text-slate-800">
                                {photo2.processing ? 'Compressing photo...' : 'Tap to Add Photo 2 (Optional)'}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                Record Time &amp; Record Stitchs table
                              </p>
                            </div>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={photo2.processing}
                              onChange={(e) => handlePhotoChange(2, e)}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Step 4: Optional Machine Readings */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                          4. Monitor Readings (Auto-Extracted or Manual)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Details are automatically read from your photo on submit, or tap to preview
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {(photo1.prepared || photo2.prepared) && (
                          <button
                            type="button"
                            onClick={() => void handleAutoReadPhoto()}
                            disabled={extractingPreview}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60"
                          >
                            <ScanText className={`h-3.5 w-3.5 ${extractingPreview ? 'animate-pulse' : ''}`} />
                            {extractingPreview ? 'Reading...' : 'Auto-Read Photo'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowOptionalFields((prev) => !prev)}
                          className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-600 shadow-xs"
                        >
                          {showOptionalFields ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </div>

                    {showOptionalFields && (
                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Total Stitches (TotalSTI / Record)
                          </label>
                          <input
                            type="number"
                            min={0}
                            inputMode="numeric"
                            value={totalStitches}
                            onChange={(e) => setTotalStitches(e.target.value)}
                            placeholder="e.g. 208079"
                            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Emb Time
                          </label>
                          <input
                            type="text"
                            value={embTime}
                            onChange={(e) => setEmbTime(e.target.value)}
                            placeholder="e.g. 03:14:13"
                            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Design Name / No.
                          </label>
                          <input
                            type="text"
                            value={designName}
                            onChange={(e) => setDesignName(e.target.value)}
                            placeholder="e.g. 1059- PLAZ"
                            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Overall Works
                          </label>
                          <input
                            type="number"
                            min={0}
                            inputMode="numeric"
                            value={overallWorks}
                            onChange={(e) => setOverallWorks(e.target.value)}
                            placeholder="e.g. 5"
                            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Thread Breaks (Overall T.B.)
                          </label>
                          <input
                            type="number"
                            min={0}
                            inputMode="numeric"
                            value={threadBreaks}
                            onChange={(e) => setThreadBreaks(e.target.value)}
                            placeholder="e.g. 142"
                            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Power On Time / Stop Time
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={powerOnTime}
                              onChange={(e) => setPowerOnTime(e.target.value)}
                              placeholder="On 19:00:43"
                              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs"
                            />
                            <input
                              type="text"
                              value={stopTime}
                              onChange={(e) => setStopTime(e.target.value)}
                              placeholder="Stop 15:46:30"
                              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs"
                            />
                          </div>
                        </div>

                        <div className="sm:col-span-2 md:col-span-3">
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Notes / Remarks (Optional)
                          </label>
                          <input
                            type="text"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Any issue, thread change, machine stop reason..."
                            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || photo1.processing || photo2.processing}
                    className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-700 active:scale-[0.99] disabled:opacity-60"
                  >
                    <Upload className="h-4 w-4" />
                    {submitting ? 'Uploading Monitor Report...' : 'Submit Monitor Report'}
                  </button>
                </div>
              )}
            </form>

            {/* Worker Upload History */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">My Recent Uploads</h2>
                  <p className="text-xs text-slate-500">
                    Tap a photo to zoom and inspect your submitted machine monitor screens
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                  {logs.length} record(s)
                </span>
              </div>

              {logs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                  No monitor photos uploaded yet. Submit your first daily machine report above!
                </div>
              ) : (
                <div className="space-y-3">
                  {logs.map((log) => (
                    <div
                      key={log._id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/40 p-3.5 transition hover:border-indigo-200"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-lg bg-[#172554] px-2 py-0.5 text-xs font-bold text-white">
                              {log.machineCode}
                            </span>
                            <span className="text-sm font-bold text-slate-900">
                              {log.machineName}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                log.shift === 'Night'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : log.shift === 'Full Day'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {log.shift} Shift
                            </span>
                          </div>
                          <p className="tabular-nums mt-1 text-xs font-medium text-slate-500">
                            Date: <strong className="text-slate-800">{formatDateDisplay(log.dateKey)}</strong>
                            {log.designName ? ` · Design: ${log.designName}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openLogDetail(log._id)}
                            disabled={detailLoading}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <ZoomIn className="h-3.5 w-3.5 text-indigo-600" />
                            View Photos
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteLog(log)}
                            aria-label="Delete upload"
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-600 hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Captured Readings Badges */}
                      {(log.totalStitches != null ||
                        log.embTime ||
                        log.threadBreaks != null ||
                        log.overallWorks != null) && (
                        <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
                          {log.totalStitches != null && (
                            <span className="tabular-nums rounded-lg bg-white px-2.5 py-1 font-semibold text-slate-700 ring-1 ring-slate-200">
                              Stitches: {log.totalStitches.toLocaleString()}
                            </span>
                          )}
                          {log.embTime && (
                            <span className="tabular-nums rounded-lg bg-white px-2.5 py-1 font-semibold text-slate-700 ring-1 ring-slate-200">
                              Emb Time: {log.embTime}
                            </span>
                          )}
                          {log.overallWorks != null && (
                            <span className="tabular-nums rounded-lg bg-white px-2.5 py-1 font-semibold text-slate-700 ring-1 ring-slate-200">
                              Works: {log.overallWorks}
                            </span>
                          )}
                          {log.threadBreaks != null && (
                            <span className="tabular-nums rounded-lg bg-white px-2.5 py-1 font-semibold text-slate-700 ring-1 ring-slate-200">
                              T.B.: {log.threadBreaks}
                            </span>
                          )}
                        </div>
                      )}

                      {log.notes && (
                        <p className="mt-2 text-xs text-slate-600">
                          <span className="font-semibold">Note:</span> {log.notes}
                        </p>
                      )}

                      {/* Photo Thumbnails */}
                      <div className="mt-3 flex flex-wrap gap-2.5">
                        {log.photos.map((photo, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => void openLogDetail(log._id)}
                            className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white"
                          >
                            <img
                              src={
                                photo.thumbnailUrl ||
                                photo.imageUrl ||
                                photo.thumbnailDataUrl ||
                                photo.dataUrl
                              }
                              alt={photo.label || `Photo ${idx + 1}`}
                              className="h-24 w-32 object-cover transition group-hover:scale-105"
                            />
                            <span className="absolute bottom-1 left-1 right-1 truncate rounded bg-slate-900/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                              {photo.label || `Photo ${idx + 1}`}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Full-Resolution Photo Viewer Modal */}
      {detailLog && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {detailLog.machineCode} · {detailLog.machineName}
                  </h3>
                  <p className="tabular-nums text-xs text-slate-500">
                    {formatDateDisplay(detailLog.dateKey)} · {detailLog.shift} Shift
                    {detailLog.designName ? ` · Design ${detailLog.designName}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailLog(null)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {detailLog.photos.map((p, idx) => (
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
                        className="max-h-[60vh] w-full object-contain bg-black"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </MachineWorkerLayout>
  );
};
