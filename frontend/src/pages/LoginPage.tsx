import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Cpu,
  Eye,
  EyeOff,
  Factory,
  Lock,
  Server,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react';
import { LoginPortal, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiBaseUrl, setApiBaseUrl } from '../services/api';
import { ErrorBanner } from '../components/common/ErrorBanner';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [portal, setPortal] = useState<LoginPortal>('admin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [showServerConfig, setShowServerConfig] = useState(false);
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());

  const handleSaveServerUrl = () => {
    setApiBaseUrl(apiUrl);
    showToast('Cloud API server URL updated.', 'success');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const user = await login({ username: username.trim(), password, portal });
      showToast(`Welcome back, ${user.fullName}`, 'success');
      if (user.role === 'admin') {
        navigate('/admin/dashboard', { replace: true });
      } else if (user.role === 'machine_worker') {
        navigate('/machine-worker/upload', { replace: true });
      } else {
        navigate('/employee/attendance', { replace: true });
      }
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#172554] to-[#1e3a8a] px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(79,70,229,0.22),transparent_45%)]" />

      <div className="relative w-full max-w-md rounded-3xl border border-white/10 bg-white p-5 shadow-2xl xs:p-7 sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3.5 flex h-13 w-13 items-center justify-center rounded-2xl bg-[#172554] p-3 text-white shadow-card">
            <Factory className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">GarmentFlow</h1>
          <p className="mt-1 text-sm text-slate-500">
            Garment Production &amp; Workforce ERP
          </p>
        </div>

        {/* Role Portal Switcher */}
        <div className="mb-5 grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setPortal('admin');
              setError(null);
            }}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-xs font-semibold transition sm:flex-row sm:gap-1.5 ${
              portal === 'admin'
                ? 'bg-[#172554] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Admin</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPortal('employee');
              setError(null);
            }}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-xs font-semibold transition sm:flex-row sm:gap-1.5 ${
              portal === 'employee'
                ? 'bg-[#172554] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="h-4 w-4 shrink-0" />
            <span>Employee</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPortal('machine_worker');
              setError(null);
            }}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-xs font-semibold transition sm:flex-row sm:gap-1.5 ${
              portal === 'machine_worker'
                ? 'bg-[#172554] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Cpu className="h-4 w-4 shrink-0" />
            <span className="text-center leading-tight">Machine</span>
          </button>
        </div>

        <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
          {portal === 'admin'
            ? 'Authorized Administrators: Manage garment orders, cloth entries, customers, staff, attendance, machines, and reports.'
            : portal === 'machine_worker'
            ? 'Embroidery Machine Workers: Upload daily machine monitor photos & shift production readings.'
            : 'Designers & Staff: View your personal daily and monthly attendance summary.'}
        </div>

        <ErrorBanner error={error} className="mb-4" />

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Username <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                required
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={
                  portal === 'admin'
                    ? 'Enter admin username'
                    : portal === 'machine_worker'
                    ? 'Enter machine worker username'
                    : 'Enter employee username'
                }
                className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm transition focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                required
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-12 text-sm transition focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[48px] w-full rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting
              ? 'Signing in...'
              : portal === 'admin'
              ? 'Sign In to Admin Panel'
              : portal === 'machine_worker'
              ? 'Sign In to Machine Worker Panel'
              : 'Sign In to Employee Panel'}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={() => setShowServerConfig((prev) => !prev)}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-medium text-slate-500 transition hover:text-indigo-600"
          >
            <Server className="h-3.5 w-3.5" />
            {showServerConfig ? 'Hide API Server Settings' : 'Configure Cloud API Server URL'}
          </button>

          {showServerConfig && (
            <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <label className="block text-xs font-semibold text-slate-700">
                Backend API Base URL
              </label>
              <input
                type="url"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                placeholder="https://your-api-domain.com/api"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveServerUrl}
                  className="min-h-[44px] rounded-xl bg-[#172554] px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Save URL
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
