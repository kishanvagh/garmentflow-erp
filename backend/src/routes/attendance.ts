import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import JSZip from 'jszip';
import mongoose from 'mongoose';
import multer from 'multer';
import { z } from 'zod';
import { authenticate, AuthenticatedRequest, AuthenticatedUser } from '../middleware/auth';
import { requireAdmin, requireEmployee } from '../middleware/rbac';
import { validateBody } from '../middleware/validate';
import { AttendanceModel } from '../models/Attendance';
import { AttendanceUploadModel } from '../models/AttendanceUpload';
import { EmployeeModel } from '../models/Employee';
import { AppSettingsModel } from '../models/AppSettings';
import { UserModel } from '../models/User';
import {
  calculateWorkingHours,
  determineAttendanceStatus,
  ensureSmartOfficeSyncKey,
  groupRawPunchesToDailyRows,
  importAttendanceRecords,
  normalizeDateKey,
  parseAttendanceSpreadsheet,
} from '../services/attendanceImportService';
import { logActivity } from '../services/activityLogService';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const attendanceUpsertSchema = z.object({
  employeeId: z.string().min(1, 'Employee is required'),
  attendanceDate: z.string().min(1, 'Attendance date is required'),
  checkInTime: z.string().nullable().optional(),
  checkOutTime: z.string().nullable().optional(),
  status: z.enum(['Present', 'Absent', 'Half Day', 'Late']).optional(),
  totalWorkingHours: z.coerce.number().min(0).max(24).optional(),
  notes: z.string().max(300).optional().default(''),
});

const apiImportSchema = z.object({
  deviceName: z.string().trim().optional().default('Fingerprint Machine API'),
  records: z
    .array(
      z.object({
        employeeId: z.string().optional(),
        biometricId: z.string().optional(),
        attendanceDate: z.string(),
        checkInTime: z.string().optional(),
        checkOutTime: z.string().optional(),
        status: z.string().optional(),
        totalWorkingHours: z.coerce.number().min(0).max(24).optional(),
        durationMinutes: z.coerce.number().min(0).max(1440).optional(),
        tDuration: z.union([z.string(), z.number()]).optional(),
      })
    )
    .min(1, 'At least one attendance record is required'),
});

const smartOfficeSyncSchema = z
  .object({
    deviceName: z.string().trim().optional().default('SmartOffice Suite 20.71 (MS Access)'),
    records: z
      .array(
        z.object({
          employeeId: z.string().optional(),
          biometricId: z.string().optional(),
          attendanceDate: z.string(),
          checkInTime: z.string().optional(),
          checkOutTime: z.string().optional(),
          status: z.string().optional(),
          totalWorkingHours: z.coerce.number().min(0).max(24).optional(),
          durationMinutes: z.coerce.number().min(0).max(1440).optional(),
          tDuration: z.union([z.string(), z.number()]).optional(),
        })
      )
      .optional(),
    punches: z
      .array(
        z.object({
          employeeId: z.string().optional(),
          biometricId: z.string().optional(),
          punchDateTime: z.string(),
        })
      )
      .optional(),
  })
  .refine(
    (d) => (d.records && d.records.length > 0) || (d.punches && d.punches.length > 0),
    'Either records or punches array must be provided'
  );

function buildMonthlySummary(
  records: Array<{ status: string; totalWorkingHours: number }>,
  month: number,
  year: number
) {
  return {
    month,
    year,
    presentDays: records.filter((r) => r.status === 'Present').length,
    absentDays: records.filter((r) => r.status === 'Absent').length,
    halfDays: records.filter((r) => r.status === 'Half Day').length,
    lateDays: records.filter((r) => r.status === 'Late').length,
    totalWorkingHours:
      Math.round(records.reduce((sum, r) => sum + (r.totalWorkingHours || 0), 0) * 100) / 100,
    totalMarkedDays: records.length,
  };
}

/**
 * EMPLOYEE SELF-ONLY ENDPOINT
 * Strictly scoped to req.user.employeeRef so an employee can NEVER view other employees' records.
 */
router.get('/my', authenticate, requireEmployee, async (req: AuthenticatedRequest, res, next) => {
  try {
    const now = new Date();
    const month = Math.min(12, Math.max(1, Number(req.query.month) || now.getUTCMonth() + 1));
    const year = Math.min(2100, Math.max(2000, Number(req.query.year) || now.getUTCFullYear()));
    const prefix = `${year}-${String(month).padStart(2, '0')}`;

    const employee = await EmployeeModel.findById(req.user!.employeeRef);
    if (!employee) {
      res.status(404).json({ error: 'Employee profile not found.' });
      return;
    }

    const records = await AttendanceModel.find({
      employee: employee._id,
      dateKey: { $regex: `^${prefix}` },
    })
      .select('-uploadedBy -uploadBatchId')
      .sort({ dateKey: 1 });

    res.json({
      employee: {
        id: employee._id.toString(),
        employeeId: employee.employeeId,
        fullName: employee.fullName,
        department: employee.department,
        status: employee.status,
      },
      month,
      year,
      summary: buildMonthlySummary(records, month, year),
      records,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * SmartOffice Suite 20.71 (Windows MS Access Sync Agent) Endpoint.
 * Authenticates via persistent `x-sync-key` header OR standard Admin Bearer JWT.
 */
router.post(
  '/smartoffice-sync',
  validateBody(smartOfficeSyncSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const providedKey = String(req.headers['x-sync-key'] || '').trim();
      let actor: AuthenticatedUser | null = null;

      if (providedKey) {
        const expectedKey = await ensureSmartOfficeSyncKey();
        const a = Buffer.from(providedKey);
        const b = Buffer.from(expectedKey);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          res.status(401).json({ error: 'Invalid SmartOffice sync key.', code: 'INVALID_SYNC_KEY' });
          return;
        }
        const adminUser = await UserModel.findOne({ role: 'admin', isActive: true }).sort({
          createdAt: 1,
        });
        if (!adminUser) {
          res.status(500).json({ error: 'No active administrator account found for sync audit.' });
          return;
        }
        actor = {
          id: adminUser._id.toString(),
          username: adminUser.username,
          role: adminUser.role,
          fullName: `${adminUser.fullName} (SmartOffice Sync)`,
        };
      } else {
        // Fallback to standard Admin JWT auth
        await new Promise<void>((resolve, reject) => {
          authenticate(req, res, (err?: unknown) => {
            if (err) reject(err);
            else resolve();
          });
        });
        if (res.headersSent) return;
        if (req.user?.role !== 'admin') {
          res.status(403).json({
            error: 'Access denied. Administrator permissions or valid sync key required.',
            code: 'FORBIDDEN_ADMIN_ONLY',
          });
          return;
        }
        actor = req.user;
      }

      const payload = req.body as z.infer<typeof smartOfficeSyncSchema>;
      const rows =
        payload.records && payload.records.length > 0
          ? payload.records
          : groupRawPunchesToDailyRows(payload.punches || []);

      if (rows.length === 0) {
        res.status(400).json({ error: 'No valid attendance punches found in sync payload.' });
        return;
      }

      const batch = await importAttendanceRecords({
        rows,
        fileName: payload.deviceName,
        source: 'API',
        actor,
      });

      await AppSettingsModel.findOneAndUpdate(
        { key: 'default' },
        {
          $set: {
            fingerprintSyncEnabled: true,
            lastSmartOfficeSyncAt: new Date(),
          },
        },
        { upsert: true }
      );

      await logActivity({
        actor,
        action: 'SMARTOFFICE_SYNC',
        entityType: 'AttendanceUpload',
        entityId: batch._id.toString(),
        details: {
          deviceName: payload.deviceName,
          importedCount: batch.importedCount,
          updatedCount: batch.updatedCount,
          skippedDuplicates: batch.skippedDuplicates,
          errorCount: batch.errorCount,
        },
      });

      res.status(201).json({ batch });
    } catch (err) {
      next(err);
    }
  }
);

// All routes below require Admin role
router.use(authenticate, requireAdmin);

router.get('/smartoffice-status', async (_req, res, next) => {
  try {
    const syncKey = await ensureSmartOfficeSyncKey();
    const [settings, lastBatch] = await Promise.all([
      AppSettingsModel.findOne({ key: 'default' }),
      AttendanceUploadModel.findOne({ source: 'API' })
        .populate('uploadedBy', 'username fullName')
        .sort({ createdAt: -1 }),
    ]);

    res.json({
      syncKey,
      lastSyncAt: settings?.lastSmartOfficeSyncAt || lastBatch?.createdAt || null,
      lastBatch,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/smartoffice-bundle', async (req, res, next) => {
  try {
    const syncKey = await ensureSmartOfficeSyncKey();
    let apiUrl = String(req.query.apiUrl || 'http://localhost:5001/api')
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/health$/i, '');
    if (apiUrl && !apiUrl.toLowerCase().endsWith('/api')) {
      apiUrl = `${apiUrl}/api`;
    }
    const mdbPath = String(req.query.mdbPath || '').trim();

    const syncDir = path.resolve(__dirname, '../../../integrations/smartoffice-access-sync');
    const filesToInclude = [
      'sync-smartoffice.ps1',
      'test-connection.bat',
      'run-sync.bat',
      'install-task.bat',
      'README.md',
    ];

    const zip = new JSZip();
    for (const fileName of filesToInclude) {
      const fullPath = path.join(syncDir, fileName);
      if (fs.existsSync(fullPath)) {
        zip.file(fileName, fs.readFileSync(fullPath, 'utf8'));
      }
    }

    const configPayload = {
      mdbPath,
      apiUrl,
      syncKey,
      deviceName: 'SmartOffice Suite 20.71 (MS Access)',
      lookbackDays: 7,
      employeeTable: '',
      logTablePattern: '',
    };
    zip.file('config.json', JSON.stringify(configPayload, null, 2));

    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="GarmentFlow-SmartOffice-Sync.zip"');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const now = new Date();
    const month = Math.min(12, Math.max(1, Number(req.query.month) || now.getUTCMonth() + 1));
    const year = Math.min(2100, Math.max(2000, Number(req.query.year) || now.getUTCFullYear()));
    const employeeId = String(req.query.employeeId || '').trim();
    const prefix = `${year}-${String(month).padStart(2, '0')}`;

    const query: Record<string, unknown> = {
      dateKey: { $regex: `^${prefix}` },
    };
    if (employeeId) {
      query.employee = new mongoose.Types.ObjectId(employeeId);
    }

    const records = await AttendanceModel.find(query)
      .populate('employee', 'employeeId fullName department status')
      .populate('uploadedBy', 'username fullName')
      .sort({ dateKey: -1, employeeCode: 1 });

    res.json({
      month,
      year,
      summary: buildMonthlySummary(records, month, year),
      records,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  validateBody(attendanceUpsertSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = req.body as z.infer<typeof attendanceUpsertSchema>;
      const employee = await EmployeeModel.findById(payload.employeeId);
      if (!employee) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      const dateKey = normalizeDateKey(payload.attendanceDate);
      if (!dateKey) {
        res.status(400).json({ error: 'Invalid attendance date.' });
        return;
      }

      const existing = await AttendanceModel.findOne({ employee: employee._id, dateKey });
      if (existing) {
        res.status(409).json({
          error: `Attendance already exists for ${employee.employeeId} on ${dateKey}. Edit the existing record instead.`,
        });
        return;
      }

      const settings = (await AppSettingsModel.findOne({ key: 'default' })) || {
        shiftStartTime: '09:00',
        lateGraceMinutes: 15,
        halfDayThresholdHours: 5,
      };

      const workingHours =
        payload.totalWorkingHours !== undefined
          ? payload.totalWorkingHours
          : calculateWorkingHours(payload.checkInTime, payload.checkOutTime);

      const status =
        payload.status ||
        determineAttendanceStatus({
          checkInTime: payload.checkInTime,
          checkOutTime: payload.checkOutTime,
          workingHours,
          shiftStartTime: settings.shiftStartTime,
          lateGraceMinutes: settings.lateGraceMinutes,
          halfDayThresholdHours: settings.halfDayThresholdHours,
        });

      const record = await AttendanceModel.create({
        employee: employee._id,
        employeeCode: employee.employeeId,
        attendanceDate: new Date(`${dateKey}T00:00:00.000Z`),
        dateKey,
        checkInTime: payload.checkInTime || null,
        checkOutTime: payload.checkOutTime || null,
        status,
        totalWorkingHours: workingHours,
        source: 'Manual',
        notes: payload.notes || '',
        uploadedBy: new mongoose.Types.ObjectId(req.user!.id),
      });

      await logActivity({
        actor: req.user!,
        action: 'ADD_ATTENDANCE',
        entityType: 'Attendance',
        entityId: record._id.toString(),
        details: { employeeId: employee.employeeId, dateKey, status },
      });

      res.status(201).json({ record });
    } catch (err) {
      next(err);
    }
  }
);

router.put('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const record = await AttendanceModel.findById(req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Attendance record not found.' });
      return;
    }

    const { checkInTime, checkOutTime, status, totalWorkingHours, notes } = req.body as {
      checkInTime?: string | null;
      checkOutTime?: string | null;
      status?: 'Present' | 'Absent' | 'Half Day' | 'Late';
      totalWorkingHours?: number;
      notes?: string;
    };

    if (checkInTime !== undefined) record.checkInTime = checkInTime || null;
    if (checkOutTime !== undefined) record.checkOutTime = checkOutTime || null;
    if (notes !== undefined) record.notes = notes;
    if (status && ['Present', 'Absent', 'Half Day', 'Late'].includes(status)) {
      record.status = status;
    }
    if (totalWorkingHours !== undefined) {
      record.totalWorkingHours = Number(totalWorkingHours);
    } else if (checkInTime !== undefined || checkOutTime !== undefined) {
      record.totalWorkingHours = calculateWorkingHours(record.checkInTime, record.checkOutTime);
    }

    await record.save();

    await logActivity({
      actor: req.user!,
      action: 'EDIT_ATTENDANCE',
      entityType: 'Attendance',
      entityId: record._id.toString(),
      details: { employeeCode: record.employeeCode, dateKey: record.dateKey, status: record.status },
    });

    res.json({ record });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const deleted = await AttendanceModel.findByIdAndDelete(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Attendance record not found.' });
      return;
    }

    await logActivity({
      actor: req.user!,
      action: 'DELETE_ATTENDANCE',
      entityType: 'Attendance',
      entityId: deleted._id.toString(),
      details: { employeeCode: deleted.employeeCode, dateKey: deleted.dateKey },
    });

    res.json({ message: 'Attendance record deleted.' });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/import',
  upload.single('file'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please upload a CSV or Excel (.xlsx) attendance file.' });
        return;
      }

      const ext = req.file.originalname.toLowerCase().endsWith('.csv') ? 'CSV' : 'XLSX';
      const rows = parseAttendanceSpreadsheet(req.file.buffer, req.file.originalname);
      if (rows.length === 0) {
        res.status(400).json({ error: 'Uploaded file contains no attendance rows.' });
        return;
      }

      const batch = await importAttendanceRecords({
        rows,
        fileName: req.file.originalname,
        source: ext,
        actor: req.user!,
      });

      await logActivity({
        actor: req.user!,
        action: 'IMPORT_ATTENDANCE_FILE',
        entityType: 'AttendanceUpload',
        entityId: batch._id.toString(),
        details: {
          fileName: batch.fileName,
          importedCount: batch.importedCount,
          skippedDuplicates: batch.skippedDuplicates,
          errorCount: batch.errorCount,
        },
      });

      res.status(201).json({ batch });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Phase 2 Fingerprint Machine API Ingestion Endpoint
 */
router.post(
  '/import-api',
  validateBody(apiImportSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = req.body as z.infer<typeof apiImportSchema>;
      const batch = await importAttendanceRecords({
        rows: payload.records,
        fileName: payload.deviceName,
        source: 'API',
        actor: req.user!,
      });

      await logActivity({
        actor: req.user!,
        action: 'IMPORT_ATTENDANCE_API',
        entityType: 'AttendanceUpload',
        entityId: batch._id.toString(),
        details: {
          deviceName: payload.deviceName,
          importedCount: batch.importedCount,
          skippedDuplicates: batch.skippedDuplicates,
        },
      });

      res.status(201).json({ batch });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/uploads', async (_req, res, next) => {
  try {
    const uploads = await AttendanceUploadModel.find()
      .populate('uploadedBy', 'username fullName')
      .sort({ createdAt: -1 })
      .limit(50);
    res.json({ uploads });
  } catch (err) {
    next(err);
  }
});

export default router;
