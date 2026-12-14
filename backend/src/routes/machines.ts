import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { toDateOnlyKey } from '@garment/shared';
import { authenticate, AuthenticatedRequest } from '../middleware/auth';
import { requireAdmin, requireMachineWorker } from '../middleware/rbac';
import { validateBody } from '../middleware/validate';
import { MachineModel } from '../models/Machine';
import { MachineLogModel } from '../models/MachineLog';
import { UserModel } from '../models/User';
import { logActivity } from '../services/activityLogService';
import { extractMonitorDataFromPhotos } from '../services/machinePhotoOcrService';
import {
  deleteCloudinaryPhotos,
  getCloudinaryStatus,
  uploadMonitorPhotoToCloudinary,
} from '../services/cloudinaryService';

const router = Router();

const photoInputSchema = z.object({
  label: z.string().trim().max(80).optional().default(''),
  mimeType: z
    .string()
    .trim()
    .refine((v) => v.startsWith('image/'), 'Only image files are allowed.'),
  sizeBytes: z.number().min(1).max(6 * 1024 * 1024),
  thumbnailDataUrl: z
    .string()
    .refine((v) => v.startsWith('data:image/'), 'Invalid image thumbnail format.')
    .optional(),
  dataUrl: z
    .string()
    .refine((v) => v.startsWith('data:image/'), 'Invalid image data URL.')
    .refine((v) => v.length <= 6 * 1024 * 1024, 'Photo is too large after compression (max ~4.5 MB).'),
});

const createWorkerLogSchema = z.object({
  machineId: z.string().trim().min(1, 'Please select a machine.'),
  logDate: z.string().trim().min(1, 'Date is required.'),
  shift: z.enum(['Day', 'Night', 'Full Day']).optional().default('Day'),
  photos: z
    .array(photoInputSchema)
    .min(1, 'Please attach at least 1 machine monitor photo.')
    .max(4, 'Maximum 4 photos allowed per entry.'),
  totalStitches: z.number().min(0).max(999999999).nullable().optional(),
  embTime: z.string().trim().max(30).optional().default(''),
  powerOnTime: z.string().trim().max(30).optional().default(''),
  stopTime: z.string().trim().max(30).optional().default(''),
  overallWorks: z.number().min(0).max(999999).nullable().optional(),
  threadBreaks: z.number().min(0).max(999999).nullable().optional(),
  designName: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(600).optional().default(''),
});

const adminUpdateLogSchema = z.object({
  machineId: z.string().trim().min(1).optional(),
  logDate: z.string().trim().min(1).optional(),
  shift: z.enum(['Day', 'Night', 'Full Day']).optional(),
  totalStitches: z.number().min(0).max(999999999).nullable().optional(),
  embTime: z.string().trim().max(30).optional(),
  powerOnTime: z.string().trim().max(30).optional(),
  stopTime: z.string().trim().max(30).optional(),
  overallWorks: z.number().min(0).max(999999).nullable().optional(),
  threadBreaks: z.number().min(0).max(999999).nullable().optional(),
  designName: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(600).optional(),
  adminNotes: z.string().trim().max(600).optional(),
});

const machineSchema = z.object({
  machineCode: z.string().trim().min(1, 'Machine code is required.').max(40),
  machineName: z.string().trim().min(1, 'Machine name is required.').max(120),
  machineModel: z.string().trim().max(100).optional().default(''),
  heads: z.number().int().min(1).max(200).nullable().optional(),
  location: z.string().trim().max(120).optional().default(''),
  status: z.enum(['Active', 'Maintenance', 'Inactive']).optional().default('Active'),
  notes: z.string().trim().max(500).optional().default(''),
});

const createWorkerSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required.').max(120),
  workerCode: z.string().trim().max(40).optional().default(''),
  phone: z.string().trim().max(30).optional().default(''),
  username: z.string().trim().min(3, 'Username must be at least 3 characters.').max(60),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
  isActive: z.boolean().optional().default(true),
});

const updateWorkerSchema = z.object({
  fullName: z.string().trim().min(1).max(120).optional(),
  workerCode: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(30).optional(),
  username: z.string().trim().min(3).max(60).optional(),
  isActive: z.boolean().optional(),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, 'New password must be at least 6 characters.'),
});

function parseDateKeyOrThrow(raw: string): { logDate: Date; dateKey: string } {
  const key = toDateOnlyKey(raw);
  if (!key) {
    throw Object.assign(new Error('Invalid date format. Expected YYYY-MM-DD.'), { status: 400 });
  }
  return {
    logDate: new Date(`${key}T00:00:00.000Z`),
    dateKey: key,
  };
}

// List projection returning Cloudinary URLs + metadata (no heavy binary data in DB)
const LIGHTWEIGHT_LOG_PROJECTION = {
  machine: 1,
  machineCode: 1,
  machineName: 1,
  worker: 1,
  workerName: 1,
  workerUsername: 1,
  workerCode: 1,
  logDate: 1,
  dateKey: 1,
  shift: 1,
  totalStitches: 1,
  embTime: 1,
  powerOnTime: 1,
  stopTime: 1,
  overallWorks: 1,
  threadBreaks: 1,
  designName: 1,
  notes: 1,
  adminNotes: 1,
  extractedData: 1,
  createdAt: 1,
  updatedAt: 1,
  'photos.label': 1,
  'photos.mimeType': 1,
  'photos.sizeBytes': 1,
  'photos.publicId': 1,
  'photos.imageUrl': 1,
  'photos.thumbnailUrl': 1,
  'photos.thumbnailDataUrl': 1,
  'photos.uploadedAt': 1,
};

router.use(authenticate);

// =========================================================================
// PANEL 3: MACHINE WORKER ENDPOINTS (STRICTLY ROLE = 'machine_worker')
// =========================================================================

router.get('/worker/machines', requireMachineWorker, async (_req, res, next) => {
  try {
    const machines = await MachineModel.find({ status: { $ne: 'Inactive' } }).sort({
      status: 1,
      machineCode: 1,
    });
    res.json({
      machines,
      cloudinaryStatus: getCloudinaryStatus(),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/worker/my-logs', requireMachineWorker, async (req: AuthenticatedRequest, res, next) => {
  try {
    const machineId = String(req.query.machineId || '').trim();
    const date = String(req.query.date || '').trim();
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));

    const query: Record<string, unknown> = { worker: req.user!.id };
    if (machineId) query.machine = machineId;
    if (date) {
      const key = toDateOnlyKey(date);
      if (key) query.dateKey = key;
    }

    const logs = await MachineLogModel.find(query, LIGHTWEIGHT_LOG_PROJECTION)
      .sort({ dateKey: -1, createdAt: -1 })
      .limit(limit);

    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/worker/extract-preview',
  requireMachineWorker,
  validateBody(
    z.object({
      logDate: z.string().optional(),
      photos: z.array(photoInputSchema).min(1).max(4),
    })
  ),
  async (req, res, next) => {
    try {
      const { photos, logDate } = req.body as {
        logDate?: string;
        photos: Array<z.infer<typeof photoInputSchema>>;
      };
      const dateKey = logDate ? toDateOnlyKey(logDate) || undefined : undefined;
      const extracted = await extractMonitorDataFromPhotos(photos, dateKey);
      res.json({ extracted });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/worker/logs',
  requireMachineWorker,
  validateBody(createWorkerLogSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = req.body as z.infer<typeof createWorkerLogSchema>;
      const machine = await MachineModel.findById(payload.machineId);
      if (!machine || machine.status === 'Inactive') {
        res.status(400).json({ error: 'Selected machine is not available.' });
        return;
      }

      const { logDate, dateKey } = parseDateKeyOrThrow(payload.logDate);

      if (!getCloudinaryStatus().configured) {
        res.status(503).json({
          error:
            'Cloudinary photo storage is not configured yet. Ask administrator to add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to backend/.env.',
          code: 'CLOUDINARY_NOT_CONFIGURED',
        });
        return;
      }

      // Extract DAHAO monitor data directly from in-memory photos before/alongside Cloudinary upload
      const ocr = await extractMonitorDataFromPhotos(payload.photos, dateKey);

      const uploadedPublicIds: string[] = [];
      const cloudinaryPhotos = [];
      try {
        for (let idx = 0; idx < payload.photos.length; idx++) {
          const p = payload.photos[idx];
          const uploaded = await uploadMonitorPhotoToCloudinary({
            dataUrl: p.dataUrl,
            machineCode: machine.machineCode,
            dateKey,
            mimeType: p.mimeType,
          });
          uploadedPublicIds.push(uploaded.publicId);
          cloudinaryPhotos.push({
            label: p.label?.trim() || `Monitor Photo ${idx + 1}`,
            mimeType: uploaded.mimeType,
            sizeBytes: uploaded.sizeBytes || p.sizeBytes,
            publicId: uploaded.publicId,
            imageUrl: uploaded.imageUrl,
            thumbnailUrl: uploaded.thumbnailUrl,
            uploadedAt: new Date(),
          });
        }
      } catch (uploadErr) {
        await deleteCloudinaryPhotos(uploadedPublicIds);
        throw uploadErr;
      }

      let log;
      try {
        log = await MachineLogModel.create({
          machine: machine._id,
          machineCode: machine.machineCode,
          machineName: machine.machineName,
          worker: req.user!.id,
          workerName: req.user!.fullName,
          workerUsername: req.user!.username,
          workerCode: req.user!.workerCode || '',
          logDate,
          dateKey,
          shift: payload.shift,
          photos: cloudinaryPhotos,
          totalStitches: payload.totalStitches ?? ocr.totalStitches ?? null,
          embTime: payload.embTime || ocr.embTime || '',
          powerOnTime: payload.powerOnTime || ocr.powerOnTime || '',
          stopTime: payload.stopTime || ocr.stopTime || '',
          overallWorks: payload.overallWorks ?? ocr.overallWorks ?? null,
          threadBreaks: payload.threadBreaks ?? ocr.threadBreaks ?? null,
          designName: payload.designName || ocr.designName || '',
          notes: payload.notes || '',
          extractedData: ocr.extractedData,
        });
      } catch (dbErr) {
        await deleteCloudinaryPhotos(uploadedPublicIds);
        throw dbErr;
      }

      await logActivity({
        actor: req.user!,
        action: 'UPLOAD_MACHINE_MONITOR',
        entityType: 'MachineLog',
        entityId: log._id.toString(),
        details: {
          machineCode: machine.machineCode,
          dateKey,
          shift: payload.shift,
          photoCount: cloudinaryPhotos.length,
          storage: 'cloudinary',
        },
      });

      const lightweight = await MachineLogModel.findById(log._id, LIGHTWEIGHT_LOG_PROJECTION);
      res.status(201).json({ log: lightweight });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/worker/logs/:id', requireMachineWorker, async (req: AuthenticatedRequest, res, next) => {
  try {
    const log = await MachineLogModel.findOne({
      _id: req.params.id,
      worker: req.user!.id,
    });
    if (!log) {
      res.status(404).json({ error: 'Machine monitor report not found.' });
      return;
    }
    res.json({ log });
  } catch (err) {
    next(err);
  }
});

router.delete('/worker/logs/:id', requireMachineWorker, async (req: AuthenticatedRequest, res, next) => {
  try {
    const log = await MachineLogModel.findOneAndDelete({
      _id: req.params.id,
      worker: req.user!.id,
    });
    if (!log) {
      res.status(404).json({ error: 'Machine monitor report not found.' });
      return;
    }

    await deleteCloudinaryPhotos(log.photos.map((p) => p.publicId));

    await logActivity({
      actor: req.user!,
      action: 'DELETE_OWN_MACHINE_LOG',
      entityType: 'MachineLog',
      entityId: log._id.toString(),
      details: { machineCode: log.machineCode, dateKey: log.dateKey },
    });

    res.json({ message: 'Report deleted.' });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// ADMIN ENDPOINTS (STRICTLY ROLE = 'admin')
// =========================================================================

// Admin: Machine Workers management
router.get('/workers', requireAdmin, async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const query: Record<string, unknown> = { role: 'machine_worker' };
    if (search) {
      query.$or = [
        { fullName: { $regex: search, $options: 'i' } },
        { username: { $regex: search, $options: 'i' } },
        { workerCode: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const workers = await UserModel.find(query)
      .select('-passwordHash')
      .sort({ createdAt: -1 });

    const workerIds = workers.map((w) => w._id);
    const logsAgg = await MachineLogModel.aggregate<{
      _id: { worker: unknown; machine: unknown };
      machineCode: string;
      machineName: string;
      count: number;
      lastLogDate: string;
    }>([
      { $match: { worker: { $in: workerIds } } },
      { $sort: { dateKey: -1, createdAt: -1 } },
      {
        $group: {
          _id: { worker: '$worker', machine: '$machine' },
          machineCode: { $first: '$machineCode' },
          machineName: { $first: '$machineName' },
          count: { $sum: 1 },
          lastLogDate: { $first: '$dateKey' },
        },
      },
      { $sort: { lastLogDate: -1 } },
    ]);

    const workerStatsMap = new Map<
      string,
      {
        totalLogsCount: number;
        recentMachines: Array<{
          machineId: string;
          machineCode: string;
          machineName: string;
          lastLogDate: string;
        }>;
      }
    >();

    for (const row of logsAgg) {
      const wId = String(row._id.worker);
      const entry = workerStatsMap.get(wId) || { totalLogsCount: 0, recentMachines: [] };
      entry.totalLogsCount += row.count;
      entry.recentMachines.push({
        machineId: String(row._id.machine),
        machineCode: row.machineCode,
        machineName: row.machineName,
        lastLogDate: row.lastLogDate,
      });
      workerStatsMap.set(wId, entry);
    }

    const result = workers.map((w) => {
      const stats = workerStatsMap.get(w._id.toString());
      return {
        _id: w._id.toString(),
        workerCode: w.workerCode || '',
        fullName: w.fullName,
        phone: w.phone || '',
        username: w.username,
        isActive: w.isActive,
        lastLoginAt: w.lastLoginAt,
        totalLogsCount: stats?.totalLogsCount || 0,
        recentMachines: (stats?.recentMachines || []).slice(0, 5),
        createdAt: w.createdAt,
        updatedAt: w.updatedAt,
      };
    });

    res.json({ workers: result });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/workers',
  requireAdmin,
  validateBody(createWorkerSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = req.body as z.infer<typeof createWorkerSchema>;
      const normalizedUsername = payload.username.toLowerCase();
      const normalizedCode = payload.workerCode.trim().toUpperCase();

      const existing = await UserModel.findOne({ username: normalizedUsername });
      if (existing) {
        res.status(409).json({ error: 'Username is already taken.' });
        return;
      }

      if (normalizedCode) {
        const existingCode = await UserModel.findOne({
          role: 'machine_worker',
          workerCode: normalizedCode,
        });
        if (existingCode) {
          res.status(409).json({ error: 'Worker code is already assigned to another operator.' });
          return;
        }
      }

      const passwordHash = await bcrypt.hash(payload.password, 12);
      const user = await UserModel.create({
        username: normalizedUsername,
        passwordHash,
        role: 'machine_worker',
        fullName: payload.fullName,
        isActive: payload.isActive,
        employeeRef: null,
        workerCode: normalizedCode || undefined,
        phone: payload.phone || '',
      });

      await logActivity({
        actor: req.user!,
        action: 'CREATE_MACHINE_WORKER',
        entityType: 'User',
        entityId: user._id.toString(),
        details: { username: user.username, workerCode: normalizedCode },
      });

      res.status(201).json({
        worker: {
          _id: user._id.toString(),
          workerCode: user.workerCode || '',
          fullName: user.fullName,
          phone: user.phone || '',
          username: user.username,
          isActive: user.isActive,
          totalLogsCount: 0,
          recentMachines: [],
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/workers/:id',
  requireAdmin,
  validateBody(updateWorkerSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = req.body as z.infer<typeof updateWorkerSchema>;
      const worker = await UserModel.findOne({ _id: req.params.id, role: 'machine_worker' });
      if (!worker) {
        res.status(404).json({ error: 'Machine worker account not found.' });
        return;
      }

      if (payload.username && payload.username.toLowerCase() !== worker.username) {
        const dup = await UserModel.findOne({
          username: payload.username.toLowerCase(),
          _id: { $ne: worker._id },
        });
        if (dup) {
          res.status(409).json({ error: 'Username is already taken.' });
          return;
        }
        worker.username = payload.username.toLowerCase();
      }

      if (payload.workerCode !== undefined) {
        const code = payload.workerCode.trim().toUpperCase();
        if (code) {
          const dupCode = await UserModel.findOne({
            role: 'machine_worker',
            workerCode: code,
            _id: { $ne: worker._id },
          });
          if (dupCode) {
            res.status(409).json({ error: 'Worker code is already assigned.' });
            return;
          }
          worker.workerCode = code;
        } else {
          worker.workerCode = undefined;
        }
      }

      if (payload.fullName !== undefined) worker.fullName = payload.fullName;
      if (payload.phone !== undefined) worker.phone = payload.phone;
      if (payload.isActive !== undefined) worker.isActive = payload.isActive;

      await worker.save();

      // Sync denormalized worker info on logs if renamed
      await MachineLogModel.updateMany(
        { worker: worker._id },
        {
          $set: {
            workerName: worker.fullName,
            workerUsername: worker.username,
            workerCode: worker.workerCode || '',
          },
        }
      );

      await logActivity({
        actor: req.user!,
        action: 'UPDATE_MACHINE_WORKER',
        entityType: 'User',
        entityId: worker._id.toString(),
        details: { username: worker.username, isActive: worker.isActive },
      });

      res.json({
        worker: {
          _id: worker._id.toString(),
          workerCode: worker.workerCode || '',
          fullName: worker.fullName,
          phone: worker.phone || '',
          username: worker.username,
          isActive: worker.isActive,
          createdAt: worker.createdAt,
          updatedAt: worker.updatedAt,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/workers/:id/reset-password',
  requireAdmin,
  validateBody(resetPasswordSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { newPassword } = req.body as z.infer<typeof resetPasswordSchema>;
      const worker = await UserModel.findOne({ _id: req.params.id, role: 'machine_worker' });
      if (!worker) {
        res.status(404).json({ error: 'Machine worker account not found.' });
        return;
      }
      worker.passwordHash = await bcrypt.hash(newPassword, 12);
      await worker.save();

      await logActivity({
        actor: req.user!,
        action: 'RESET_MACHINE_WORKER_PASSWORD',
        entityType: 'User',
        entityId: worker._id.toString(),
      });

      res.json({ message: 'Machine worker password updated.' });
    } catch (err) {
      next(err);
    }
  }
);

// Admin: Machine Monitor Logs (daily monitor photos + data)
router.get('/logs', requireAdmin, async (req, res, next) => {
  try {
    const machineId = String(req.query.machineId || '').trim();
    const workerId = String(req.query.workerId || '').trim();
    const shift = String(req.query.shift || '').trim();
    const date = String(req.query.date || '').trim();
    const fromDate = String(req.query.fromDate || '').trim();
    const toDate = String(req.query.toDate || '').trim();
    const search = String(req.query.search || '').trim();

    const query: Record<string, unknown> = {};
    if (machineId) query.machine = machineId;
    if (workerId) query.worker = workerId;
    if (shift === 'Day' || shift === 'Night' || shift === 'Full Day') query.shift = shift;

    if (date) {
      const key = toDateOnlyKey(date);
      if (key) query.dateKey = key;
    } else if (fromDate || toDate) {
      const dateRange: Record<string, string> = {};
      const fromKey = fromDate ? toDateOnlyKey(fromDate) : null;
      const toKey = toDate ? toDateOnlyKey(toDate) : null;
      if (fromKey) dateRange.$gte = fromKey;
      if (toKey) dateRange.$lte = toKey;
      if (Object.keys(dateRange).length > 0) query.dateKey = dateRange;
    }

    if (search) {
      query.$or = [
        { machineCode: { $regex: search, $options: 'i' } },
        { machineName: { $regex: search, $options: 'i' } },
        { workerName: { $regex: search, $options: 'i' } },
        { workerCode: { $regex: search, $options: 'i' } },
        { designName: { $regex: search, $options: 'i' } },
        { notes: { $regex: search, $options: 'i' } },
      ];
    }

    const todayKey = new Date().toISOString().slice(0, 10);

    const [logs, todayLogs, activeMachinesCount, activeWorkersCount] = await Promise.all([
      MachineLogModel.find(query, LIGHTWEIGHT_LOG_PROJECTION)
        .sort({ dateKey: -1, createdAt: -1 })
        .limit(150),
      MachineLogModel.find(
        { dateKey: todayKey },
        { totalStitches: 1, machine: 1, worker: 1 }
      ),
      MachineModel.countDocuments({ status: 'Active' }),
      UserModel.countDocuments({ role: 'machine_worker', isActive: true }),
    ]);

    const todayStitches = todayLogs.reduce((sum, l) => sum + (l.totalStitches || 0), 0);

    res.json({
      logs,
      summary: {
        todayLogsCount: todayLogs.length,
        todayStitches,
        activeMachinesCount,
        activeWorkersCount,
      },
      cloudinaryStatus: getCloudinaryStatus(),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/logs/:id', requireAdmin, async (req, res, next) => {
  try {
    const log = await MachineLogModel.findById(req.params.id);
    if (!log) {
      res.status(404).json({ error: 'Machine monitor log not found.' });
      return;
    }
    res.json({ log });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/logs/:id',
  requireAdmin,
  validateBody(adminUpdateLogSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = req.body as z.infer<typeof adminUpdateLogSchema>;
      const log = await MachineLogModel.findById(req.params.id);
      if (!log) {
        res.status(404).json({ error: 'Machine monitor log not found.' });
        return;
      }

      if (payload.machineId) {
        const machine = await MachineModel.findById(payload.machineId);
        if (!machine) {
          res.status(400).json({ error: 'Selected machine does not exist.' });
          return;
        }
        log.machine = machine._id;
        log.machineCode = machine.machineCode;
        log.machineName = machine.machineName;
      }

      if (payload.logDate) {
        const { logDate, dateKey } = parseDateKeyOrThrow(payload.logDate);
        log.logDate = logDate;
        log.dateKey = dateKey;
      }

      if (payload.shift !== undefined) log.shift = payload.shift;
      if (payload.totalStitches !== undefined) log.totalStitches = payload.totalStitches;
      if (payload.embTime !== undefined) log.embTime = payload.embTime;
      if (payload.powerOnTime !== undefined) log.powerOnTime = payload.powerOnTime;
      if (payload.stopTime !== undefined) log.stopTime = payload.stopTime;
      if (payload.overallWorks !== undefined) log.overallWorks = payload.overallWorks;
      if (payload.threadBreaks !== undefined) log.threadBreaks = payload.threadBreaks;
      if (payload.designName !== undefined) log.designName = payload.designName;
      if (payload.notes !== undefined) log.notes = payload.notes;
      if (payload.adminNotes !== undefined) log.adminNotes = payload.adminNotes;

      await log.save();

      await logActivity({
        actor: req.user!,
        action: 'UPDATE_MACHINE_LOG',
        entityType: 'MachineLog',
        entityId: log._id.toString(),
        details: { machineCode: log.machineCode, dateKey: log.dateKey },
      });

      res.json({ log });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/logs/:id/extract', requireAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const log = await MachineLogModel.findById(req.params.id);
    if (!log) {
      res.status(404).json({ error: 'Machine monitor log not found.' });
      return;
    }

    const ocr = await extractMonitorDataFromPhotos(log.photos, log.dateKey);

    if (ocr.totalStitches != null) log.totalStitches = ocr.totalStitches;
    if (ocr.embTime) log.embTime = ocr.embTime;
    if (ocr.powerOnTime) log.powerOnTime = ocr.powerOnTime;
    if (ocr.stopTime) log.stopTime = ocr.stopTime;
    if (ocr.overallWorks != null) log.overallWorks = ocr.overallWorks;
    if (ocr.threadBreaks != null) log.threadBreaks = ocr.threadBreaks;
    if (ocr.designName) log.designName = ocr.designName;
    log.extractedData = ocr.extractedData;

    await log.save();

    await logActivity({
      actor: req.user!,
      action: 'EXTRACT_MACHINE_LOG_OCR',
      entityType: 'MachineLog',
      entityId: log._id.toString(),
      details: {
        machineCode: log.machineCode,
        engine: ocr.extractedData.ocrEngine,
        designsCount: ocr.extractedData.designs?.length || 0,
        stitchRecordsCount: ocr.extractedData.stitchRecords?.length || 0,
      },
    });

    res.json({ log, extracted: ocr });
  } catch (err) {
    next(err);
  }
});

router.delete('/logs/:id', requireAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const deleted = await MachineLogModel.findByIdAndDelete(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Machine monitor log not found.' });
      return;
    }

    await deleteCloudinaryPhotos(deleted.photos.map((p) => p.publicId));

    await logActivity({
      actor: req.user!,
      action: 'DELETE_MACHINE_LOG',
      entityType: 'MachineLog',
      entityId: deleted._id.toString(),
      details: { machineCode: deleted.machineCode, dateKey: deleted.dateKey },
    });

    res.json({ message: 'Machine monitor log deleted.' });
  } catch (err) {
    next(err);
  }
});

// Admin: Machines CRUD + associated workers summary
router.get('/', requireAdmin, async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const query: Record<string, unknown> = {};
    if (search) {
      query.$or = [
        { machineCode: { $regex: search, $options: 'i' } },
        { machineName: { $regex: search, $options: 'i' } },
        { machineModel: { $regex: search, $options: 'i' } },
        { location: { $regex: search, $options: 'i' } },
      ];
    }
    if (status === 'Active' || status === 'Maintenance' || status === 'Inactive') {
      query.status = status;
    }

    const machines = await MachineModel.find(query).sort({ machineCode: 1 });
    const machineIds = machines.map((m) => m._id);

    const machineWorkersAgg = await MachineLogModel.aggregate<{
      _id: { machine: unknown; worker: unknown };
      workerName: string;
      workerUsername: string;
      workerCode: string;
      count: number;
      lastLogDate: string;
    }>([
      { $match: { machine: { $in: machineIds } } },
      { $sort: { dateKey: -1, createdAt: -1 } },
      {
        $group: {
          _id: { machine: '$machine', worker: '$worker' },
          workerName: { $first: '$workerName' },
          workerUsername: { $first: '$workerUsername' },
          workerCode: { $first: '$workerCode' },
          count: { $sum: 1 },
          lastLogDate: { $first: '$dateKey' },
        },
      },
      { $sort: { lastLogDate: -1 } },
    ]);

    const statsMap = new Map<
      string,
      {
        totalLogsCount: number;
        lastLogDate: string | null;
        recentWorkers: Array<{
          workerId: string;
          workerName: string;
          workerUsername: string;
          workerCode?: string;
          lastLogDate: string;
        }>;
      }
    >();

    for (const row of machineWorkersAgg) {
      const mId = String(row._id.machine);
      const entry = statsMap.get(mId) || {
        totalLogsCount: 0,
        lastLogDate: null,
        recentWorkers: [],
      };
      entry.totalLogsCount += row.count;
      if (!entry.lastLogDate || row.lastLogDate > entry.lastLogDate) {
        entry.lastLogDate = row.lastLogDate;
      }
      entry.recentWorkers.push({
        workerId: String(row._id.worker),
        workerName: row.workerName,
        workerUsername: row.workerUsername,
        workerCode: row.workerCode || undefined,
        lastLogDate: row.lastLogDate,
      });
      statsMap.set(mId, entry);
    }

    const result = machines.map((m) => {
      const stats = statsMap.get(m._id.toString());
      return {
        ...m.toObject(),
        totalLogsCount: stats?.totalLogsCount || 0,
        lastLogDate: stats?.lastLogDate || null,
        recentWorkers: (stats?.recentWorkers || []).slice(0, 6),
      };
    });

    res.json({ machines: result });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireAdmin,
  validateBody(machineSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = req.body as z.infer<typeof machineSchema>;
      const code = payload.machineCode.trim().toUpperCase();
      const dup = await MachineModel.findOne({ machineCode: code });
      if (dup) {
        res.status(409).json({ error: `Machine code ${code} already exists.` });
        return;
      }

      const machine = await MachineModel.create({
        machineCode: code,
        machineName: payload.machineName,
        machineModel: payload.machineModel || '',
        heads: payload.heads ?? null,
        location: payload.location || '',
        status: payload.status,
        notes: payload.notes || '',
      });

      await logActivity({
        actor: req.user!,
        action: 'CREATE_MACHINE',
        entityType: 'Machine',
        entityId: machine._id.toString(),
        details: { machineCode: machine.machineCode, machineName: machine.machineName },
      });

      res.status(201).json({ machine });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/:id',
  requireAdmin,
  validateBody(machineSchema.partial()),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = req.body as Partial<z.infer<typeof machineSchema>>;
      const machine = await MachineModel.findById(req.params.id);
      if (!machine) {
        res.status(404).json({ error: 'Machine not found.' });
        return;
      }

      if (payload.machineCode) {
        const nextCode = payload.machineCode.trim().toUpperCase();
        if (nextCode !== machine.machineCode) {
          const dup = await MachineModel.findOne({
            machineCode: nextCode,
            _id: { $ne: machine._id },
          });
          if (dup) {
            res.status(409).json({ error: `Machine code ${nextCode} already exists.` });
            return;
          }
          machine.machineCode = nextCode;
        }
      }

      if (payload.machineName !== undefined) machine.machineName = payload.machineName;
      if (payload.machineModel !== undefined) machine.machineModel = payload.machineModel;
      if (payload.heads !== undefined) machine.heads = payload.heads;
      if (payload.location !== undefined) machine.location = payload.location;
      if (payload.status !== undefined) machine.status = payload.status;
      if (payload.notes !== undefined) machine.notes = payload.notes;

      await machine.save();

      await MachineLogModel.updateMany(
        { machine: machine._id },
        {
          $set: {
            machineCode: machine.machineCode,
            machineName: machine.machineName,
          },
        }
      );

      await logActivity({
        actor: req.user!,
        action: 'UPDATE_MACHINE',
        entityType: 'Machine',
        entityId: machine._id.toString(),
        details: { machineCode: machine.machineCode, status: machine.status },
      });

      res.json({ machine });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:id', requireAdmin, async (req: AuthenticatedRequest, res, next) => {
  try {
    const machine = await MachineModel.findById(req.params.id);
    if (!machine) {
      res.status(404).json({ error: 'Machine not found.' });
      return;
    }

    const logCount = await MachineLogModel.countDocuments({ machine: machine._id });
    if (logCount > 0) {
      res.status(400).json({
        error: `Cannot delete ${machine.machineCode} because it has ${logCount} monitor report(s). Set its status to Inactive instead.`,
      });
      return;
    }

    await machine.deleteOne();
    await logActivity({
      actor: req.user!,
      action: 'DELETE_MACHINE',
      entityType: 'Machine',
      entityId: machine._id.toString(),
      details: { machineCode: machine.machineCode },
    });

    res.json({ message: 'Machine deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
