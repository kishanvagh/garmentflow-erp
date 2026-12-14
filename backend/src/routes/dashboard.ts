import { Router } from 'express';
import { PRODUCTION_STAGES_ORDER, ProductionStageName } from '@garment/shared';
import { authenticate } from '../middleware/auth';
import { requireAdmin } from '../middleware/rbac';
import { OrderModel } from '../models/Order';
import { CustomerModel } from '../models/Customer';
import { EmployeeModel } from '../models/Employee';
import { AttendanceModel } from '../models/Attendance';
import { ClothOrderModel } from '../models/ClothOrder';
import { formatOrderResponse } from '../services/orderWorkflowService';

const router = Router();
router.use(authenticate, requireAdmin);

router.get('/summary', async (_req, res, next) => {
  try {
    const now = new Date();
    const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const todayKey = now.toISOString().slice(0, 10);

    const [
      totalOrders,
      inProgressOrders,
      completedOrders,
      deliveredThisMonth,
      totalCustomers,
      totalEmployees,
      stageAgg,
      recentOrderDocs,
      delayedOrderDocs,
      recentCustomers,
      activeEmployeeCount,
      todayAttendance,
    ] = await Promise.all([
      OrderModel.countDocuments(),
      OrderModel.countDocuments({ status: { $ne: 'Completed' } }),
      OrderModel.countDocuments({ status: 'Completed' }),
      OrderModel.countDocuments({
        status: 'Completed',
        finalDeliveryDate: { $gte: startOfMonth },
      }),
      CustomerModel.countDocuments(),
      EmployeeModel.countDocuments(),
      OrderModel.aggregate<{ _id: ProductionStageName; count: number }>([
        { $group: { _id: '$currentStage', count: { $sum: 1 } } },
      ]),
      OrderModel.find().sort({ updatedAt: -1 }).limit(8),
      OrderModel.find({
        status: { $ne: 'Completed' },
        updatedAt: { $lte: sevenDaysAgo },
      })
        .sort({ updatedAt: 1 })
        .limit(10),
      CustomerModel.find().sort({ createdAt: -1 }).limit(6),
      EmployeeModel.countDocuments({ status: 'Active' }),
      AttendanceModel.find({ dateKey: todayKey }),
    ]);

    const stageCounts = PRODUCTION_STAGES_ORDER.reduce(
      (acc, stage) => {
        acc[stage] = 0;
        return acc;
      },
      {} as Record<ProductionStageName, number>
    );
    for (const item of stageAgg) {
      if (item._id in stageCounts) {
        stageCounts[item._id] = item.count;
      }
    }

    const orderIds = [...recentOrderDocs, ...delayedOrderDocs].map((o) => o._id);
    const clothDocs = await ClothOrderModel.find({ orderId: { $in: orderIds } });
    const clothMap = new Map<string, typeof clothDocs>();
    for (const c of clothDocs) {
      const key = c.orderId.toString();
      if (!clothMap.has(key)) clothMap.set(key, []);
      clothMap.get(key)!.push(c);
    }

    const present = todayAttendance.filter((a) => a.status === 'Present').length;
    const absent = todayAttendance.filter((a) => a.status === 'Absent').length;
    const halfDay = todayAttendance.filter((a) => a.status === 'Half Day').length;
    const late = todayAttendance.filter((a) => a.status === 'Late').length;

    res.json({
      cards: {
        totalOrders,
        inProgressOrders,
        completedOrders,
        deliveredThisMonth,
        totalCustomers,
        totalEmployees,
      },
      stageCounts,
      recentOrders: recentOrderDocs.map((o) =>
        formatOrderResponse(o, clothMap.get(o._id.toString()) || [])
      ),
      delayedOrders: delayedOrderDocs.map((o) =>
        formatOrderResponse(o, clothMap.get(o._id.toString()) || [])
      ),
      recentCustomers,
      attendanceToday: {
        date: todayKey,
        totalActiveEmployees: activeEmployeeCount,
        present,
        absent,
        halfDay,
        late,
        unmarked: Math.max(0, activeEmployeeCount - todayAttendance.length),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
