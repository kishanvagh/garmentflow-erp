import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { formatDateDisplay, formatDurationHHMM, OrderDTO, ProductionStageName } from '@garment/shared';
import { apiRequest } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { exportToExcel, exportToPdf } from '../../services/exportService';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorBanner } from '../../components/common/ErrorBanner';

type ReportTab =
  | 'all_orders'
  | 'completed_orders'
  | 'pending_orders'
  | 'stage_report'
  | 'customer_report'
  | 'lot_report'
  | 'monthly_report'
  | 'attendance_report';

interface OrdersReportResponse {
  orders: OrderDTO[];
  stageBreakdown: Array<{ stage: ProductionStageName; orderCount: number; totalPieces: number }>;
  customerSummary: Array<{
    customerName: string;
    totalOrders: number;
    completedOrders: number;
    totalPieces: number;
  }>;
  monthlySummary: Array<{
    month: string;
    ordersReceived: number;
    ordersCompleted: number;
    totalPieces: number;
  }>;
}

interface AttendanceReportRow {
  employeeId: string;
  fullName: string;
  department: string;
  status: string;
  presentDays: number;
  absentDays: number;
  halfDays: number;
  lateDays: number;
  totalWorkingHours: number;
}

const TABS: Array<{ key: ReportTab; label: string }> = [
  { key: 'all_orders', label: 'Total Orders' },
  { key: 'completed_orders', label: 'Completed Orders' },
  { key: 'pending_orders', label: 'Pending Orders' },
  { key: 'stage_report', label: 'Production Stage' },
  { key: 'customer_report', label: 'Customer-Wise' },
  { key: 'lot_report', label: 'Lot-Wise' },
  { key: 'monthly_report', label: 'Monthly Production' },
  { key: 'attendance_report', label: 'Employee Attendance' },
];

export const ReportsPage: React.FC = () => {
  const { showToast } = useToast();
  const now = new Date();
  const [activeTab, setActiveTab] = useState<ReportTab>('all_orders');
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [year, setYear] = useState(now.getUTCFullYear());

  const [ordersData, setOrdersData] = useState<OrdersReportResponse | null>(null);
  const [attendanceRows, setAttendanceRows] = useState<AttendanceReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const orderType =
        activeTab === 'completed_orders'
          ? 'completed'
          : activeTab === 'pending_orders'
          ? 'pending'
          : 'all';

      const [ordersRes, attRes] = await Promise.all([
        apiRequest<OrdersReportResponse>(`/reports/orders?type=${orderType}`),
        apiRequest<{ report: AttendanceReportRow[] }>(
          `/reports/attendance?month=${month}&year=${year}`
        ),
      ]);
      setOrdersData(ordersRes);
      setAttendanceRows(attRes.report);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [activeTab, month, year]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const formatMonthLabel = (yyyyMm: string) => {
    const [y, m] = yyyyMm.split('-');
    return `${m}/${y}`;
  };

  const getExportPayload = (): {
    fileName: string;
    title: string;
    columns: string[];
    rows: Array<Array<string | number>>;
    excelRows: Record<string, string | number>[];
  } => {
    if (activeTab === 'stage_report' && ordersData) {
      return {
        fileName: 'Production_Stage_Report',
        title: 'Production Stage Report',
        columns: ['Production Stage', 'Order Count', 'Total Pieces'],
        rows: ordersData.stageBreakdown.map((s) => [s.stage, s.orderCount, s.totalPieces]),
        excelRows: ordersData.stageBreakdown.map((s) => ({
          Stage: s.stage,
          Orders: s.orderCount,
          TotalPieces: s.totalPieces,
        })),
      };
    }
    if (activeTab === 'customer_report' && ordersData) {
      return {
        fileName: 'Customer_Wise_Orders_Report',
        title: 'Customer-Wise Order Report',
        columns: ['Customer', 'Total Orders', 'Completed Orders', 'Total Pieces'],
        rows: ordersData.customerSummary.map((c) => [
          c.customerName,
          c.totalOrders,
          c.completedOrders,
          c.totalPieces,
        ]),
        excelRows: ordersData.customerSummary.map((c) => ({
          Customer: c.customerName,
          TotalOrders: c.totalOrders,
          CompletedOrders: c.completedOrders,
          TotalPieces: c.totalPieces,
        })),
      };
    }
    if (activeTab === 'monthly_report' && ordersData) {
      return {
        fileName: 'Monthly_Production_Report',
        title: 'Monthly Production Report',
        columns: ['Month (MM/YYYY)', 'Orders Received', 'Orders Completed', 'Total Pieces'],
        rows: ordersData.monthlySummary.map((m) => [
          formatMonthLabel(m.month),
          m.ordersReceived,
          m.ordersCompleted,
          m.totalPieces,
        ]),
        excelRows: ordersData.monthlySummary.map((m) => ({
          Month: formatMonthLabel(m.month),
          OrdersReceived: m.ordersReceived,
          OrdersCompleted: m.ordersCompleted,
          TotalPieces: m.totalPieces,
        })),
      };
    }
    if (activeTab === 'attendance_report') {
      return {
        fileName: `Employee_Attendance_Report_${String(month).padStart(2, '0')}_${year}`,
        title: `Employee Attendance Report (${String(month).padStart(2, '0')}/${year})`,
        columns: ['Emp ID', 'Name', 'Department', 'Present', 'Absent', 'Half Day', 'Late', 'Duration'],
        rows: attendanceRows.map((r) => [
          r.employeeId,
          r.fullName,
          r.department,
          r.presentDays,
          r.absentDays,
          r.halfDays,
          r.lateDays,
          formatDurationHHMM(r.totalWorkingHours),
        ]),
        excelRows: attendanceRows.map((r) => ({
          EmployeeID: r.employeeId,
          Name: r.fullName,
          Department: r.department,
          Present: r.presentDays,
          Absent: r.absentDays,
          HalfDay: r.halfDays,
          Late: r.lateDays,
          TotalDuration: formatDurationHHMM(r.totalWorkingHours),
        })),
      };
    }

    const orders = ordersData?.orders || [];
    return {
      fileName: `Orders_Report_${activeTab}`,
      title: `Garment Orders Report (${TABS.find((t) => t.key === activeTab)?.label})`,
      columns: ['Lot No', 'Design No', 'Customer', 'Item', 'Pieces', 'Stage', 'Progress', 'Order Date'],
      rows: orders.map((o) => [
        o.lotNumber,
        o.designNumber,
        o.customerName,
        o.itemName,
        o.totalPieces,
        o.currentStage,
        `${o.progressPercentage}%`,
        formatDateDisplay(o.orderReceivedDate, ''),
      ]),
      excelRows: orders.map((o) => ({
        LotNumber: o.lotNumber,
        DesignNumber: o.designNumber,
        Customer: o.customerName,
        Item: o.itemName,
        Pieces: o.totalPieces,
        Stage: o.currentStage,
        Status: o.status,
        ProgressPercent: o.progressPercentage,
        OrderDate: formatDateDisplay(o.orderReceivedDate, ''),
        DeliveryDate: formatDateDisplay(o.finalDeliveryDate, ''),
      })),
    };
  };

  const payload = getExportPayload();

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Reports &amp; Analytics
          </h1>
          <p className="text-sm text-slate-500">
            Generate production, customer, lot, and attendance reports in Excel or PDF
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            onClick={() => {
              exportToExcel({
                fileName: payload.fileName,
                sheetName: 'Report',
                rows: payload.excelRows,
              });
              showToast('Excel report exported.', 'success');
            }}
            disabled={payload.rows.length === 0}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => {
              exportToPdf({
                fileName: payload.fileName,
                title: payload.title,
                subtitle: `Generated on ${formatDateDisplay(new Date())}`,
                columns: payload.columns,
                rows: payload.rows,
              });
              showToast('PDF report exported.', 'success');
            }}
            disabled={payload.rows.length === 0}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#172554] px-4 text-sm font-semibold text-white hover:bg-indigo-600 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Report Selector Tabs (Scrollable on Mobile) */}
      <div className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-card sm:flex-wrap">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`min-h-[44px] shrink-0 rounded-xl px-3.5 text-xs font-semibold transition sm:min-h-[38px] sm:text-sm ${
              activeTab === t.key
                ? 'bg-[#172554] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'attendance_report' && (
        <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium"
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
            className="tabular-nums min-h-[42px] w-28 rounded-xl border border-slate-200 px-3 text-sm font-medium"
          />
        </div>
      )}

      <ErrorBanner error={error} onRetry={loadReports} />

      {loading ? (
        <LoadingState label="Generating report..." variant="table" />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-card lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  {payload.columns.map((col) => (
                    <th key={col} className="whitespace-nowrap px-4 py-3.5">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payload.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={payload.columns.length}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      No data available for this report.
                    </td>
                  </tr>
                ) : (
                  payload.rows.map((row, idx) => (
                    <tr key={idx} className="transition hover:bg-slate-50">
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="tabular-nums whitespace-nowrap px-4 py-3 text-slate-800"
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Card View */}
          <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
            {payload.rows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 sm:col-span-2">
                No data available for this report.
              </div>
            ) : (
              payload.rows.map((row, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card"
                >
                  <div className="space-y-1.5">
                    {row.map((cell, cIdx) => (
                      <div key={cIdx} className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-500">
                          {payload.columns[cIdx]}
                        </span>
                        <span className="tabular-nums text-right font-bold text-slate-900">
                          {cell}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
};
