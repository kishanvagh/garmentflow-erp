import { Router } from 'express';
import { PRODUCTION_STAGES_ORDER } from '@garment/shared';
import { authenticate } from '../middleware/auth';
import { requireAdmin } from '../middleware/rbac';
import { OrderModel } from '../models/Order';
import { AttendanceModel } from '../models/Attendance';
import { EmployeeModel } from '../models/Employee';

const router = Router();
router.use(authenticate, requireAdmin);

router.get('/orders', async (req, res, next) => {
  try {
    const type = String(req.query.type || 'all');
    const month = req.query.month ? Number(req.query.month) : null;
    const year = req.query.year ? Number(req.query.year) : null;

    const filter: Record<string, unknown> = {};
    if (type === 'completed') filter.status = 'Completed';
    if (type === 'pending') filter.status = { $ne: 'Completed' };

    if (month && year) {
      const start = new Date(Date.UTC(year, month - 1, 1));
      const end = new Date(Date.UTC(year, month, 1));
      filter.orderReceivedDate = { $gte: start, $lt: end };
    }

    const orders = await OrderModel.find(filter).sort({ orderReceivedDate: -1, createdAt: -1 });

    // Stage breakdown
    const stageBreakdown = PRODUCTION_STAGES_ORDER.map((stage) => {
      const matched = orders.filter((o) => o.currentStage === stage);
      return {
        stage,
        orderCount: matched.length,
        totalPieces: matched.reduce((sum, o) => sum + o.totalPieces, 0),
      };
    });

    // Customer-wise summary
    const customerMap = new Map<
      string,
      { customerName: string; totalOrders: number; completedOrders: number; totalPieces: number }
    >();
    for (const o of orders) {
      const key = o.customerId.toString();
      const entry = customerMap.get(key) || {
        customerName: o.customerName,
        totalOrders: 0,
        completedOrders: 0,
        totalPieces: 0,
      };
      entry.totalOrders += 1;
      if (o.status === 'Completed') entry.completedOrders += 1;
      entry.totalPieces += o.totalPieces;
      customerMap.set(key, entry);
    }

    // Monthly production summary
    const monthlyMap = new Map<
      string,
      { month: string; ordersReceived: number; ordersCompleted: number; totalPieces: number }
    >();
    for (const o of orders) {
      const key = o.orderReceivedDate.toISOString().slice(0, 7);
      const entry = monthlyMap.get(key) || {
        month: key,
        ordersReceived: 0,
        ordersCompleted: 0,
        totalPieces: 0,
      };
      entry.ordersReceived += 1;
      entry.totalPieces += o.totalPieces;
      if (o.status === 'Completed') entry.ordersCompleted += 1;
      monthlyMap.set(key, entry);
    }

    res.json({
      orders,
      stageBreakdown,
      customerSummary: Array.from(customerMap.values()).sort((a, b) => b.totalOrders - a.totalOrders),
      monthlySummary: Array.from(monthlyMap.values()).sort((a, b) => b.month.localeCompare(a.month)),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/attendance', async (req, res, next) => {
  try {
    const now = new Date();
    const month = Math.min(12, Math.max(1, Number(req.query.month) || now.getUTCMonth() + 1));
    const year = Math.min(2100, Math.max(2000, Number(req.query.year) || now.getUTCFullYear()));
    const prefix = `${year}-${String(month).padStart(2, '0')}`;

    const [employees, records] = await Promise.all([
      EmployeeModel.find().sort({ employeeId: 1 }),
      AttendanceModel.find({ dateKey: { $regex: `^${prefix}` } }),
    ]);

    const byEmp = new Map<string, typeof records>();
    for (const r of records) {
      const key = r.employee.toString();
      if (!byEmp.has(key)) byEmp.set(key, []);
      byEmp.get(key)!.push(r);
    }

    const report = employees.map((emp) => {
      const empRecords = byEmp.get(emp._id.toString()) || [];
      return {
        employeeId: emp.employeeId,
        fullName: emp.fullName,
        department: emp.department,
        status: emp.status,
        presentDays: empRecords.filter((r) => r.status === 'Present').length,
        absentDays: empRecords.filter((r) => r.status === 'Absent').length,
        halfDays: empRecords.filter((r) => r.status === 'Half Day').length,
        lateDays: empRecords.filter((r) => r.status === 'Late').length,
        totalWorkingHours:
          Math.round(empRecords.reduce((s, r) => s + r.totalWorkingHours, 0) * 100) / 100,
      };
    });

    res.json({ month, year, report });
  } catch (err) {
    next(err);
  }
});

export default router;
