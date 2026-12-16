import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit2, KeyRound, Plus, Power, Search, X } from 'lucide-react';
import {
  AccountStatus,
  EmployeeDepartment,
  EmployeeDTO,
  formatDateDisplay,
  toDateOnlyKey,
} from '@garment/shared';
import { apiRequest } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { DateField } from '../../components/common/DateField';
import { ModalPortal } from '../../components/common/ModalPortal';

const DEPARTMENTS: EmployeeDepartment[] = [
  'Designer',
  'Machine Operator',
  'Stitching Staff',
  'Other Staff',
];

export const EmployeesPage: React.FC = () => {
  const { showToast } = useToast();
  const [employees, setEmployees] = useState<EmployeeDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeDTO | null>(null);
  const [employeeId, setEmployeeId] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState<EmployeeDepartment>('Designer');
  const [joiningDate, setJoiningDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<AccountStatus>('Active');
  const [biometricId, setBiometricId] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<unknown>(null);

  const [resetModalEmp, setResetModalEmp] = useState<EmployeeDTO | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (departmentFilter) qs.set('department', departmentFilter);
      const res = await apiRequest<{ employees: EmployeeDTO[] }>(`/employees?${qs.toString()}`);
      setEmployees(res.employees);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search, departmentFilter]);

  useEffect(() => {
    const t = setTimeout(() => void loadEmployees(), 200);
    return () => clearTimeout(t);
  }, [loadEmployees]);

  const openModal = (emp?: EmployeeDTO) => {
    setFormError(null);
    if (emp) {
      setEditing(emp);
      setEmployeeId(emp.employeeId);
      setFullName(emp.fullName);
      setPhone(emp.phone);
      setUsername(emp.username);
      setPassword('');
      setDepartment(emp.department);
      setJoiningDate(toDateOnlyKey(emp.joiningDate) || new Date().toISOString().slice(0, 10));
      setStatus(emp.status);
      setBiometricId(emp.biometricId || '');
    } else {
      setEditing(null);
      setEmployeeId('');
      setFullName('');
      setPhone('');
      setUsername('');
      setPassword('');
      setDepartment('Designer');
      setJoiningDate(new Date().toISOString().slice(0, 10));
      setStatus('Active');
      setBiometricId('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await apiRequest(`/employees/${editing._id}`, {
          method: 'PUT',
          body: JSON.stringify({
            employeeId,
            fullName,
            phone,
            username,
            department,
            joiningDate,
            status,
            biometricId,
          }),
        });
        showToast('Employee profile updated.', 'success');
      } else {
        await apiRequest('/employees', {
          method: 'POST',
          body: JSON.stringify({
            employeeId,
            fullName,
            phone,
            username,
            password,
            department,
            joiningDate,
            status,
            biometricId: biometricId || undefined,
          }),
        });
        showToast('New employee account created.', 'success');
      }
      setModalOpen(false);
      await loadEmployees();
    } catch (err) {
      setFormError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (emp: EmployeeDTO) => {
    const nextStatus = emp.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await apiRequest(`/employees/${emp._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast(`${emp.fullName} marked ${nextStatus}.`, 'info');
      await loadEmployees();
    } catch (err) {
      setError(err);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalEmp) return;
    setSaving(true);
    setFormError(null);
    try {
      await apiRequest(`/employees/${resetModalEmp._id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      showToast(`Password reset for ${resetModalEmp.fullName}.`, 'success');
      setResetModalEmp(null);
      setNewPassword('');
    } catch (err) {
      setFormError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Employee Management</h1>
          <p className="text-sm text-slate-500">
            Manage designers, machine operators, stitching staff, IDs, and login credentials
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Add Employee
        </button>
      </div>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Employee ID, name, username..."
            className="min-h-[44px] w-full rounded-xl border border-slate-200 pl-10 pr-3 text-sm focus:border-indigo-600 focus:outline-none"
          />
        </div>
        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700"
        >
          <option value="">All Roles / Departments</option>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      <ErrorBanner error={error} onRetry={loadEmployees} />

      {loading && employees.length === 0 ? (
        <LoadingState label="Loading employees..." variant="table" />
      ) : employees.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No employees found.
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Emp ID</th>
                  <th className="px-4 py-3.5">Full Name &amp; Username</th>
                  <th className="px-4 py-3.5">Department</th>
                  <th className="px-4 py-3.5">Joining Date</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => (
                  <tr key={emp._id} className="transition hover:bg-slate-50/80">
                    <td className="px-4 py-3.5 font-bold text-indigo-700">{emp.employeeId}</td>
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/admin/employees/${emp._id}`}
                        className="font-semibold text-slate-900 hover:text-indigo-600"
                      >
                        {emp.fullName}
                      </Link>
                      <p className="text-xs text-slate-500">
                        @{emp.username} · {emp.phone}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{emp.department}</td>
                    <td className="tabular-nums px-4 py-3.5 text-xs font-medium text-slate-600">
                      {formatDateDisplay(emp.joiningDate)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          emp.status === 'Active'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {emp.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openModal(emp)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormError(null);
                            setNewPassword('');
                            setResetModalEmp(emp);
                          }}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Reset PW
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(emp)}
                          className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                            emp.status === 'Active'
                              ? 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                              : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          {emp.status === 'Active' ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 lg:hidden">
            {employees.map((emp) => (
              <div
                key={emp._id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/admin/employees/${emp._id}`}>
                    <p className="text-xs font-bold text-indigo-600">{emp.employeeId}</p>
                    <h3 className="text-base font-bold text-slate-900">{emp.fullName}</h3>
                    <p className="tabular-nums text-xs text-slate-500">
                      @{emp.username} · {emp.department} · Joined{' '}
                      {formatDateDisplay(emp.joiningDate)}
                    </p>
                  </Link>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      emp.status === 'Active'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {emp.status}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => openModal(emp)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700"
                  >
                    <Edit2 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormError(null);
                      setNewPassword('');
                      setResetModalEmp(emp);
                    }}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700"
                  >
                    <KeyRound className="h-3.5 w-3.5" /> Reset PW
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleStatus(emp)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-800"
                  >
                    <Power className="h-3.5 w-3.5" />
                    {emp.status === 'Active' ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {modalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="animate-fade-in max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-6">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editing ? 'Edit Employee' : 'Add Employee / Designer'}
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
            <form onSubmit={handleSave} className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Employee ID <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    placeholder="e.g. EMP-001"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm uppercase"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Department / Role <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value as EmployeeDepartment)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Phone Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Joining Date (DD/MM/YYYY) <span className="text-red-500">*</span>
                  </label>
                  <DateField required value={joiningDate} onChange={setJoiningDate} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Login Username <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
                {!editing ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Initial Password <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      minLength={6}
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Account Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as AccountStatus)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Fingerprint Machine ID (Optional — Phase 2)
                </label>
                <input
                  type="text"
                  value={biometricId}
                  onChange={(e) => setBiometricId(e.target.value)}
                  placeholder="Biometric device enrollment ID"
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
                  {saving ? 'Saving...' : editing ? 'Update Employee' : 'Create Employee'}
                </button>
              </div>
            </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {resetModalEmp && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="animate-fade-in w-full max-w-sm rounded-t-3xl border border-slate-200 bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-6">
            <h3 className="text-lg font-bold text-slate-900">
              Reset Password — {resetModalEmp.fullName}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Username: @{resetModalEmp.username} ({resetModalEmp.employeeId})
            </p>
            <ErrorBanner error={formError} className="my-3" />
            <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  New Password (min 6 chars) <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  minLength={6}
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetModalEmp(null)}
                  className="min-h-[42px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  {saving ? 'Resetting...' : 'Save Password'}
                </button>
              </div>
            </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
