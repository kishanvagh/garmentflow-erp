import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { authenticate, AuthenticatedRequest } from '../middleware/auth';
import { requireAdmin } from '../middleware/rbac';
import { validateBody } from '../middleware/validate';
import { UserModel } from '../models/User';
import { logActivity } from '../services/activityLogService';
import { syncAdminDetailsAcrossOrders } from '../services/orderWorkflowService';

const router = Router();
router.use(authenticate, requireAdmin);

const createAdminSchema = z.object({
  fullName: z.string().trim().min(1, 'Admin name is required').max(120),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(60)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may contain letters, numbers, underscores, hyphens, and dots'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  phone: z.string().trim().max(30).optional().default(''),
});

const updateAdminSchema = z.object({
  fullName: z.string().trim().min(1, 'Admin name is required').max(120).optional(),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(60)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may contain letters, numbers, underscores, hyphens, and dots')
    .optional(),
  phone: z.string().trim().max(30).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128).optional(),
});

const updateAdminPasswordSchema = z.object({
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
});

function formatAdmin(user: {
  _id: { toString(): string };
  username: string;
  fullName: string;
  phone?: string;
  isActive: boolean;
  lastLoginAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    _id: user._id.toString(),
    username: user.username,
    fullName: user.fullName,
    phone: user.phone || '',
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

router.get('/', async (_req, res, next) => {
  try {
    const admins = await UserModel.find({ role: 'admin' })
      .select('-passwordHash')
      .sort({ createdAt: 1 });
    res.json({ admins: admins.map(formatAdmin) });
  } catch (err) {
    next(err);
  }
});

router.post('/', validateBody(createAdminSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const payload = req.body as z.infer<typeof createAdminSchema>;
    const normalizedUsername = payload.username.toLowerCase();

    const existing = await UserModel.findOne({ username: normalizedUsername });
    if (existing) {
      res.status(409).json({
        error: `Username "${normalizedUsername}" is already taken.`,
        code: 'DUPLICATE_USERNAME',
      });
      return;
    }

    const passwordHash = await bcrypt.hash(payload.password, 12);
    const admin = await UserModel.create({
      username: normalizedUsername,
      passwordHash,
      role: 'admin',
      fullName: payload.fullName,
      phone: payload.phone || '',
      isActive: true,
    });

    await logActivity({
      actor: req.user!,
      action: 'CREATE_ADMIN',
      entityType: 'User',
      entityId: admin._id.toString(),
      details: { username: admin.username, fullName: admin.fullName },
    });

    res.status(201).json({ admin: formatAdmin(admin) });
  } catch (err) {
    next(err);
  }
});

router.put(
  '/:id',
  validateBody(updateAdminSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = req.body as z.infer<typeof updateAdminSchema>;
      const admin = await UserModel.findOne({ _id: String(req.params.id), role: 'admin' });
      if (!admin) {
        res.status(404).json({ error: 'Administrator account not found.' });
        return;
      }

      const isSelf = admin._id.toString() === req.user!.id;
      if (isSelf && payload.isActive === false) {
        res.status(400).json({
          error: 'You cannot deactivate your own currently logged-in administrator account.',
        });
        return;
      }

      if (payload.isActive === false && admin.isActive) {
        const otherActiveCount = await UserModel.countDocuments({
          role: 'admin',
          isActive: true,
          _id: { $ne: admin._id },
        });
        if (otherActiveCount === 0) {
          res.status(400).json({
            error: 'At least one active administrator account must remain enabled.',
          });
          return;
        }
      }

      if (payload.username !== undefined) {
        const normalizedUsername = payload.username.toLowerCase();
        if (normalizedUsername !== admin.username) {
          const dup = await UserModel.findOne({
            username: normalizedUsername,
            _id: { $ne: admin._id },
          });
          if (dup) {
            res.status(409).json({
              error: `Username "${normalizedUsername}" is already taken.`,
              code: 'DUPLICATE_USERNAME',
            });
            return;
          }
          admin.username = normalizedUsername;
        }
      }

      const identityChanged =
        (payload.fullName !== undefined && payload.fullName !== admin.fullName) ||
        payload.username !== undefined;

      if (payload.fullName !== undefined) {
        admin.fullName = payload.fullName;
      }
      if (payload.phone !== undefined) {
        admin.phone = payload.phone;
      }
      if (payload.isActive !== undefined) {
        admin.isActive = payload.isActive;
      }
      if (payload.password !== undefined) {
        admin.passwordHash = await bcrypt.hash(payload.password, 12);
      }

      await admin.save();

      if (identityChanged) {
        await syncAdminDetailsAcrossOrders(
          admin._id.toString(),
          admin.fullName,
          admin.username
        );
      }

      await logActivity({
        actor: req.user!,
        action: 'UPDATE_ADMIN',
        entityType: 'User',
        entityId: admin._id.toString(),
        details: {
          username: admin.username,
          fullName: admin.fullName,
          isActive: admin.isActive,
          passwordUpdated: Boolean(payload.password),
        },
      });

      res.json({ admin: formatAdmin(admin) });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/password',
  validateBody(updateAdminPasswordSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { newPassword } = req.body as z.infer<typeof updateAdminPasswordSchema>;
      const admin = await UserModel.findOne({ _id: String(req.params.id), role: 'admin' });
      if (!admin) {
        res.status(404).json({ error: 'Administrator account not found.' });
        return;
      }

      admin.passwordHash = await bcrypt.hash(newPassword, 12);
      await admin.save();

      await logActivity({
        actor: req.user!,
        action: 'UPDATE_ADMIN_PASSWORD',
        entityType: 'User',
        entityId: admin._id.toString(),
        details: { username: admin.username },
      });

      res.json({ message: `Password updated for ${admin.fullName}.` });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
