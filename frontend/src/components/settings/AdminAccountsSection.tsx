import React, { useCallback, useEffect, useState } from 'react';
import {
  Edit2,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { AdminUserDTO, formatDateTimeDisplay } from '@garment/shared';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ErrorBanner } from '../common/ErrorBanner';
import { ModalPortal } from '../common/ModalPortal';

export const AdminAccountsSection: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();

  const [admins, setAdmins] = useState<AdminUserDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);

  // Add / Edit admin modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdminUserDTO | null>(null);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [modalError, setModalError] = useState<unknown>(null);

  // Reset / Update password modal for a specific admin
  const [passwordTarget, setPasswordTarget] = useState<AdminUserDTO | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<unknown>(null);

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ admins: AdminUserDTO[] }>('/admins');
      setAdmins(res.admins);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  const openCreateModal = () => {
    setEditingAdmin(null);
    setFullName('');
    setUsername('');
    setPhone('');
    setPassword('');
    setShowPassword(false);
    setIsActive(true);
    setModalError(null);
    setFormOpen(true);
  };

  const openEditModal = (admin: AdminUserDTO) => {
    setEditingAdmin(admin);
    setFullName(admin.fullName);
    setUsername(admin.username);
    setPhone(admin.phone || '');
    setPassword('');
    setShowPassword(false);
    setIsActive(admin.isActive);
    setModalError(null);
    setFormOpen(true);
  };

  const openPasswordModal = (admin: AdminUserDTO) => {
    setPasswordTarget(admin);
    setResetNewPassword('');
    setShowResetPassword(false);
    setPasswordError(null);
  };

  const handleSaveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setModalError(null);
    try {
      if (editingAdmin) {
        const body: Record<string, unknown> = {
          fullName: fullName.trim(),
          username: username.trim(),
          phone: phone.trim(),
          isActive,
        };
        if (password.trim()) {
          body.password = password;
        }
        const res = await apiRequest<{ admin: AdminUserDTO }>(`/admins/${editingAdmin._id}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
        setAdmins((prev) => prev.map((a) => (a._id === res.admin._id ? res.admin : a)));
        if (res.admin._id === user?.id) {
          await refreshUser();
        }
        showToast(`Updated admin "${res.admin.fullName}".`, 'success');
      } else {
        const res = await apiRequest<{ admin: AdminUserDTO }>('/admins', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            username: username.trim(),
            phone: phone.trim(),
            password,
          }),
        });
        setAdmins((prev) => [...prev, res.admin]);
        showToast(`Admin "${res.admin.fullName}" created.`, 'success');
      }
      setFormOpen(false);
    } catch (err) {
      setModalError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    setSaving(true);
    setPasswordError(null);
    try {
      await apiRequest(`/admins/${passwordTarget._id}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ newPassword: resetNewPassword }),
      });
      showToast(`Password updated for ${passwordTarget.fullName}.`, 'success');
      setPasswordTarget(null);
      setResetNewPassword('');
    } catch (err) {
      setPasswordError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Admin Accounts &amp; Stage Attribution
            </h2>
            <p className="text-xs text-slate-500">
              Add multiple administrators so every completed order stage records who completed it,
              and update admin names or passwords here.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Add Admin
        </button>
      </div>

      <ErrorBanner error={error} onRetry={loadAdmins} />

      {loading && admins.length === 0 ? (
        <div className="space-y-2">
          <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-2.5 md:hidden">
            {admins.map((admin) => {
              const isSelf = admin._id === user?.id;
              return (
                <div
                  key={admin._id}
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {admin.fullName}
                        </p>
                        {isSelf && (
                          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                            You
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        @{admin.username}
                        {admin.phone ? ` · ${admin.phone}` : ''}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        admin.isActive
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {admin.isActive ? (
                        <UserCheck className="h-3 w-3" />
                      ) : (
                        <UserX className="h-3 w-3" />
                      )}
                      {admin.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p className="tabular-nums text-[11px] text-slate-500">
                    Last login:{' '}
                    {admin.lastLoginAt ? formatDateTimeDisplay(admin.lastLoginAt) : 'Never'}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(admin)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Edit2 className="h-3.5 w-3.5 text-indigo-600" />
                      Edit Name
                    </button>
                    <button
                      type="button"
                      onClick={() => openPasswordModal(admin)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
                      Password
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Admin Name</th>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {admins.map((admin) => {
                  const isSelf = admin._id === user?.id;
                  return (
                    <tr key={admin._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{admin.fullName}</span>
                          {isSelf && (
                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                              You
                            </span>
                          )}
                        </div>
                        {admin.phone && (
                          <p className="text-xs text-slate-500">{admin.phone}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-600">@{admin.username}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            admin.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {admin.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="tabular-nums px-4 py-3 text-xs text-slate-500">
                        {admin.lastLoginAt ? formatDateTimeDisplay(admin.lastLoginAt) : 'Never'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(admin)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Edit2 className="h-3.5 w-3.5 text-indigo-600" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => openPasswordModal(admin)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
                            Password
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Create / Edit Admin Modal */}
      {formOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="animate-fade-in flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-2xl sm:pb-0">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
                <h3 className="text-lg font-bold text-slate-900">
                  {editingAdmin ? `Edit Admin · ${editingAdmin.fullName}` : 'Add New Admin'}
                </h3>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  aria-label="Close modal"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form
                id="admin-account-form"
                onSubmit={handleSaveAdmin}
                className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
              >
                <ErrorBanner error={modalError} />

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Admin Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Kishan Patel"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Username <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    minLength={3}
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. kishan.admin"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Phone Number (Optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    {editingAdmin
                      ? 'New Password (leave blank to keep existing)'
                      : 'Password (min 6 chars)'}{' '}
                    {!editingAdmin && <span className="text-red-500">*</span>}
                  </label>
                  <div className="relative">
                    <input
                      required={!editingAdmin}
                      minLength={editingAdmin ? undefined : 6}
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={editingAdmin ? 'Optional new password' : 'Enter password'}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 pl-3.5 pr-11 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {editingAdmin && (
                  <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                    <div>
                      <span className="block text-sm font-semibold text-slate-800">
                        Account Active
                      </span>
                      <span className="text-xs text-slate-500">
                        {editingAdmin._id === user?.id
                          ? 'You cannot deactivate your own active session.'
                          : 'Inactive admins cannot log in.'}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      disabled={editingAdmin._id === user?.id}
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="h-5 w-5 rounded border-slate-300 text-indigo-600"
                    />
                  </label>
                )}
              </form>

              <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5 sm:flex-row sm:justify-end sm:pb-3.5">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="admin-account-form"
                  disabled={saving}
                  className="min-h-[44px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingAdmin ? 'Save Changes' : 'Create Admin'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Update / Reset Password Modal */}
      {passwordTarget && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="animate-fade-in flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-2xl sm:pb-0">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                    @{passwordTarget.username}
                  </span>
                  <h3 className="text-lg font-bold text-slate-900">
                    Update Password · {passwordTarget.fullName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPasswordTarget(null)}
                  aria-label="Close modal"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form
                id="admin-reset-password-form"
                onSubmit={handleSaveAdminPassword}
                className="space-y-4 px-5 py-4"
              >
                <ErrorBanner error={passwordError} />
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    New Password (min 6 chars) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      required
                      minLength={6}
                      type={showResetPassword ? 'text' : 'password'}
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="Enter new password"
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 pl-3.5 pr-11 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPassword((prev) => !prev)}
                      aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                    >
                      {showResetPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </form>

              <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5 sm:flex-row sm:justify-end sm:pb-3.5">
                <button
                  type="button"
                  onClick={() => setPasswordTarget(null)}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="admin-reset-password-form"
                  disabled={saving}
                  className="min-h-[44px] rounded-xl bg-[#172554] px-5 text-sm font-semibold text-white hover:bg-indigo-600 disabled:opacity-50"
                >
                  {saving ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
