import React, { useCallback, useEffect, useState } from 'react';
import {
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  RefreshCw,
  Save,
  Server,
  User,
} from 'lucide-react';
import { formatDateTimeDisplay } from '@garment/shared';
import { apiRequest, getApiBaseUrl, setApiBaseUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { AdminAccountsSection } from '../../components/settings/AdminAccountsSection';

interface SettingsDTO {
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  shiftStartTime: string;
  shiftEndTime: string;
  lateGraceMinutes: number;
  halfDayThresholdHours: number;
  fingerprintSyncEnabled: boolean;
  fingerprintDeviceNote: string;
  smartOfficeSyncKey?: string;
}

interface ActivityLogItem {
  _id: string;
  actorUsername: string;
  action: string;
  entityType: string;
  createdAt: string;
}

export const SettingsPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const [settings, setSettings] = useState<SettingsDTO | null>(null);
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [profileName, setProfileName] = useState(user?.fullName || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());

  useEffect(() => {
    if (user?.fullName) {
      setProfileName(user.fullName);
    }
  }, [user?.fullName]);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, logRes] = await Promise.all([
        apiRequest<{ settings: SettingsDTO }>('/settings'),
        apiRequest<{ logs: ActivityLogItem[] }>('/settings/activity-logs'),
      ]);
      setSettings(sRes.settings);
      setLogs(logRes.logs);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{ settings: SettingsDTO }>('/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(res.settings);
      showToast('Application settings saved.', 'success');
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfileName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName: profileName.trim() }),
      });
      await refreshUser();
      showToast('Your admin display name has been updated.', 'success');
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      showToast('Admin password updated successfully.', 'success');
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const data = await apiRequest<Record<string, unknown>>('/settings/backup');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `garmentflow_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Database backup exported.', 'success');
    } catch (err) {
      setError(err);
    }
  };

  if (loading && !settings) {
    return <LoadingState label="Loading application settings..." variant="cards" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Application Settings</h1>
        <p className="text-sm text-slate-500">
          Company profile, shift rules, cloud database backup, and security settings
        </p>
      </div>

      <ErrorBanner error={error} onRetry={loadSettings} />

      {settings && (
        <form
          onSubmit={handleSaveSettings}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-card"
        >
          <h2 className="text-base font-bold text-slate-900">
            Company &amp; Attendance Shift Configuration
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Company Name
              </label>
              <input
                required
                type="text"
                value={settings.companyName}
                onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Contact Phone
              </label>
              <input
                type="text"
                value={settings.companyPhone}
                onChange={(e) => setSettings({ ...settings, companyPhone: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Factory Address
              </label>
              <input
                type="text"
                value={settings.companyAddress}
                onChange={(e) => setSettings({ ...settings, companyAddress: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Shift Start Time
              </label>
              <input
                type="time"
                value={settings.shiftStartTime}
                onChange={(e) => setSettings({ ...settings, shiftStartTime: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Shift End Time
              </label>
              <input
                type="time"
                value={settings.shiftEndTime}
                onChange={(e) => setSettings({ ...settings, shiftEndTime: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Late Grace Period (Minutes)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={settings.lateGraceMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, lateGraceMinutes: Number(e.target.value) })
                }
                className="tabular-nums min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Half-Day Threshold (Hours)
              </label>
              <input
                type="number"
                step="0.5"
                min={1}
                max={12}
                value={settings.halfDayThresholdHours}
                onChange={(e) =>
                  setSettings({ ...settings, halfDayThresholdHours: Number(e.target.value) })
                }
                className="tabular-nums min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Fingerprint className="h-5 w-5 text-indigo-600" />
              SmartOffice Suite 20.71 (MS Access) Sync Integration
            </div>
            <p className="text-xs text-slate-600">{settings.fingerprintDeviceNote}</p>
            {settings.smartOfficeSyncKey && (
              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                <input
                  readOnly
                  value={settings.smartOfficeSyncKey}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs text-slate-700"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(settings.smartOfficeSyncKey || '');
                      showToast('Sync key copied.', 'info');
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Key
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void apiRequest<{ smartOfficeSyncKey: string }>(
                        '/settings/regenerate-sync-key',
                        { method: 'POST' }
                      )
                        .then((res) => {
                          setSettings((prev) =>
                            prev ? { ...prev, smartOfficeSyncKey: res.smartOfficeSyncKey } : prev
                          );
                          showToast('SmartOffice Sync Key rotated.', 'success');
                        })
                        .catch(setError);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Rotate
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Save className="h-4 w-4" />
              Save Settings
            </button>
          </div>
        </form>
      )}

      <AdminAccountsSection />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <form onSubmit={handleSaveProfileName} className="space-y-3 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-2">
              <User className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">Your Admin Name &amp; Password</h2>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Your Display Name
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  required
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 px-3 text-sm"
                />
                <button
                  type="submit"
                  disabled={saving || !profileName.trim()}
                  className="min-h-[44px] rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Update Name
                </button>
              </div>
            </div>
          </form>

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900">Change Your Password</h3>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Current Password
              </label>
              <div className="relative">
                <input
                  required
                  type={showCurrentPassword ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 pl-3 pr-11 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((p) => !p)}
                  aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                New Password (min 6 chars)
              </label>
              <div className="relative">
                <input
                  required
                  minLength={6}
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 pl-3 pr-11 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((p) => !p)}
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-[#172554] px-5 text-sm font-semibold text-white hover:bg-indigo-600"
            >
              Update Password
            </button>
          </form>
        </div>

        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div>
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">MongoDB Atlas Backup</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Export a full JSON snapshot of customers, orders, cloth entries, employees, and
              attendance.
            </p>
            <button
              type="button"
              onClick={() => void handleDownloadBackup()}
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              <Download className="h-4 w-4 text-indigo-600" />
              Download JSON Backup
            </button>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center gap-2">
              <Server className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">Device API Server URL</h2>
            </div>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 px-3 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  setApiBaseUrl(apiUrl);
                  showToast('API server URL updated for this device.', 'success');
                }}
                className="min-h-[44px] rounded-xl bg-[#172554] px-4 text-xs font-semibold text-white hover:bg-indigo-600"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <h2 className="mb-3 text-base font-bold text-slate-900">Recent Administrative Activity</h2>
        <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
          {logs.map((log) => (
            <div
              key={log._id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5"
            >
              <span className="font-semibold text-slate-800">
                @{log.actorUsername} · {log.action} ({log.entityType})
              </span>
              <span className="tabular-nums text-slate-500">
                {formatDateTimeDisplay(log.createdAt)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
