import React from 'react';
import { Cpu, Factory, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const MachineWorkerLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#172554] px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white shadow-sm">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500 shadow-sm">
              <Factory className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight">
                GarmentFlow Machine Portal
              </p>
              <p className="truncate text-xs text-indigo-200">
                {user?.fullName}
                {user?.workerCode ? ` · ${user.workerCode}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-600"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 p-3.5 pb-10 sm:p-6">
        <div className="animate-fade-in">{children}</div>
      </main>

      <footer className="border-t border-slate-200 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 text-center text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <Cpu className="h-3.5 w-3.5 text-indigo-600" />
          Embroidery Machine Daily Monitor Upload — Machine Worker Access Only
        </span>
      </footer>
    </div>
  );
};
