import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { LoadingState } from './components/common/LoadingState';
import { AdminLayout } from './components/layout/AdminLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/admin/DashboardPage';
import { OrdersPage } from './pages/admin/OrdersPage';
import { OrderDetailPage } from './pages/admin/OrderDetailPage';
import { CustomersPage } from './pages/admin/CustomersPage';
import { CustomerDetailPage } from './pages/admin/CustomerDetailPage';
import { EmployeesPage } from './pages/admin/EmployeesPage';
import { EmployeeDetailPage } from './pages/admin/EmployeeDetailPage';
import { AttendancePage } from './pages/admin/AttendancePage';
import { MachinesPage } from './pages/admin/MachinesPage';
import { ReportsPage } from './pages/admin/ReportsPage';
import { SettingsPage } from './pages/admin/SettingsPage';
import { EmployeeAttendancePage } from './pages/employee/EmployeeAttendancePage';
import { MachineWorkerPage } from './pages/machineWorker/MachineWorkerPage';

function getHomeRouteForRole(role: string): string {
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'machine_worker') return '/machine-worker/upload';
  return '/employee/attendance';
}

const ProtectedAdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState label="Verifying session..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to={getHomeRouteForRole(user.role)} replace />;
  return <>{children}</>;
};

const ProtectedEmployeeRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState label="Verifying session..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'employee') return <Navigate to={getHomeRouteForRole(user.role)} replace />;
  return <>{children}</>;
};

const ProtectedMachineWorkerRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState label="Verifying session..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'machine_worker') {
    return <Navigate to={getHomeRouteForRole(user.role)} replace />;
  }
  return <>{children}</>;
};

const RootRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState label="Loading GarmentFlow..." />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getHomeRouteForRole(user.role)} replace />;
};

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <HashRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          {/* PANEL 1: ADMIN PANEL */}
          <Route
            path="/admin"
            element={
              <ProtectedAdminRoute>
                <AdminLayout />
              </ProtectedAdminRoute>
            }
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="orders/:id" element={<OrderDetailPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="customers/:id" element={<CustomerDetailPage />} />
            <Route path="employees" element={<EmployeesPage />} />
            <Route path="employees/:id" element={<EmployeeDetailPage />} />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="machines" element={<MachinesPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          {/* PANEL 2: EMPLOYEE / DESIGNER PANEL */}
          <Route
            path="/employee/attendance"
            element={
              <ProtectedEmployeeRoute>
                <EmployeeAttendancePage />
              </ProtectedEmployeeRoute>
            }
          />

          {/* PANEL 3: MACHINE WORKER PANEL */}
          <Route
            path="/machine-worker/upload"
            element={
              <ProtectedMachineWorkerRoute>
                <MachineWorkerPage />
              </ProtectedMachineWorkerRoute>
            }
          />

          <Route path="/" element={<RootRedirect />} />
          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
    </ToastProvider>
  );
}

export default App;
