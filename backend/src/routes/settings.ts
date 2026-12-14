import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, AuthenticatedRequest } from '../middleware/auth';
import { requireAdmin } from '../middleware/rbac';
import { validateBody } from '../middleware/validate';
import { AppSettingsModel } from '../models/AppSettings';
import { ActivityLogModel } from '../models/ActivityLog';
import { CustomerModel } from '../models/Customer';
import { OrderModel } from '../models/Order';
import { ClothOrderModel } from '../models/ClothOrder';
import { EmployeeModel } from '../models/Employee';
import { AttendanceModel } from '../models/Attendance';
import { logActivity } from '../services/activityLogService';
import { ensureSmartOfficeSyncKey } from '../services/attendanceImportService';

const router = Router();
router.use(authenticate, requireAdmin);

const updateSettingsSchema = z.object({
  companyName: z.string().trim().min(1).max(150),
  companyAddress: z.string().trim().max(400).optional().default(''),
  companyPhone: z.string().trim().max(40).optional().default(''),
  shiftStartTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM 24h format'),
  shiftEndTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM 24h format'),
  lateGraceMinutes: z.coerce.number().int().min(0).max(120),
  halfDayThresholdHours: z.coerce.number().min(1).max(12),
  fingerprintSyncEnabled: z.boolean().optional().default(false),
  fingerprintDeviceNote: z.string().max(500).optional().default(''),
});

router.get('/', async (_req, res, next) => {
  try {
    await ensureSmartOfficeSyncKey();
    const settings = await AppSettingsModel.findOne({ key: 'default' });
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.post('/regenerate-sync-key', async (req: AuthenticatedRequest, res, next) => {
  try {
    const newKey = crypto.randomBytes(24).toString('hex');
    const settings = await AppSettingsModel.findOneAndUpdate(
      { key: 'default' },
      { $set: { smartOfficeSyncKey: newKey } },
      { new: true, upsert: true }
    );
    await logActivity({
      actor: req.user!,
      action: 'REGENERATE_SMARTOFFICE_SYNC_KEY',
      entityType: 'AppSettings',
      entityId: settings._id.toString(),
    });
    res.json({ smartOfficeSyncKey: settings.smartOfficeSyncKey });
  } catch (err) {
    next(err);
  }
});

router.put(
  '/',
  validateBody(updateSettingsSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = req.body as z.infer<typeof updateSettingsSchema>;
      const settings = await AppSettingsModel.findOneAndUpdate(
        { key: 'default' },
        { ...payload, key: 'default' },
        { new: true, upsert: true, runValidators: true }
      );

      await logActivity({
        actor: req.user!,
        action: 'UPDATE_SETTINGS',
        entityType: 'AppSettings',
        entityId: settings._id.toString(),
      });

      res.json({ settings });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/activity-logs', async (_req, res, next) => {
  try {
    const logs = await ActivityLogModel.find().sort({ createdAt: -1 }).limit(100);
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

router.get('/backup', async (req: AuthenticatedRequest, res, next) => {
  try {
    const [customers, orders, clothOrders, employees, attendance, settings] = await Promise.all([
      CustomerModel.find(),
      OrderModel.find(),
      ClothOrderModel.find(),
      EmployeeModel.find(),
      AttendanceModel.find(),
      AppSettingsModel.findOne({ key: 'default' }),
    ]);

    await logActivity({
      actor: req.user!,
      action: 'EXPORT_BACKUP',
      entityType: 'System',
    });

    res.json({
      exportedAt: new Date().toISOString(),
      collections: {
        customers,
        orders,
        clothOrders,
        employees,
        attendance,
        settings,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
