import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env';
import { UserModel } from '../models/User';
import { EmployeeModel } from '../models/Employee';
import { authenticate, AuthenticatedRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { logActivity } from '../services/activityLogService';
import { syncAdminDetailsAcrossOrders } from '../services/orderWorkflowService';

const router = Router();

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
  portal: z.enum(['admin', 'employee', 'machine_worker', 'auto']).optional().default('auto'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters'),
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(1, 'Name is required').max(120),
});

router.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const { username, password, portal } = req.body as z.infer<typeof loginSchema>;
    const normalizedUsername = username.toLowerCase();

    const user = await UserModel.findOne({ username: normalizedUsername });
    if (!user) {
      res.status(401).json({ error: 'Invalid username or password.', code: 'INVALID_CREDENTIALS' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({
        error: 'This account is deactivated. Please contact your administrator.',
        code: 'ACCOUNT_INACTIVE',
      });
      return;
    }

    if (portal === 'admin' && user.role !== 'admin') {
      res.status(403).json({
        error: 'Administrator credentials are required for the Admin Panel.',
        code: 'PORTAL_MISMATCH',
      });
      return;
    }

    if (portal === 'employee' && user.role !== 'employee') {
      res.status(403).json({
        error: 'Employee credentials are required for the Employee Panel.',
        code: 'PORTAL_MISMATCH',
      });
      return;
    }

    if (portal === 'machine_worker' && user.role !== 'machine_worker') {
      res.status(403).json({
        error: 'Machine Worker credentials are required for the Machine Worker Panel.',
        code: 'PORTAL_MISMATCH',
      });
      return;
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) {
      res.status(401).json({ error: 'Invalid username or password.', code: 'INVALID_CREDENTIALS' });
      return;
    }

    let employeeCode: string | null = null;
    if (user.employeeRef) {
      const emp = await EmployeeModel.findById(user.employeeRef);
      if (emp && emp.status === 'Inactive') {
        res.status(403).json({
          error: 'Employee account is inactive. Please contact administrator.',
          code: 'ACCOUNT_INACTIVE',
        });
        return;
      }
      employeeCode = emp?.employeeId || null;
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = jwt.sign(
      {
        sub: user._id.toString(),
        role: user.role,
        username: user.username,
      },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
    );

    res.json({
      token,
      user: {
        id: user._id.toString(),
        username: user.username,
        role: user.role,
        fullName: user.fullName,
        isActive: user.isActive,
        employeeRef: user.employeeRef ? user.employeeRef.toString() : null,
        employeeCode,
        workerCode: user.workerCode || null,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = req.user!;
    let employeeCode: string | null = null;
    let employeeProfile = null;
    if (user.employeeRef) {
      const emp = await EmployeeModel.findById(user.employeeRef);
      employeeCode = emp?.employeeId || null;
      employeeProfile = emp;
    }
    res.json({
      user: {
        ...user,
        employeeCode,
        employeeProfile,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/change-password',
  authenticate,
  validateBody(changePasswordSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
      const user = await UserModel.findById(req.user!.id);
      if (!user) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const valid = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!valid) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }

      user.passwordHash = await bcrypt.hash(newPassword, 12);
      await user.save();

      await logActivity({
        actor: req.user!,
        action: 'CHANGE_PASSWORD',
        entityType: 'User',
        entityId: user._id.toString(),
      });

      res.json({ message: 'Password updated successfully.' });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/profile',
  authenticate,
  validateBody(updateProfileSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { fullName } = req.body as z.infer<typeof updateProfileSchema>;
      const user = await UserModel.findById(req.user!.id);
      if (!user) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      user.fullName = fullName;
      await user.save();

      if (user.role === 'admin') {
        await syncAdminDetailsAcrossOrders(user._id.toString(), user.fullName, user.username);
      }

      await logActivity({
        actor: {
          ...req.user!,
          fullName: user.fullName,
        },
        action: 'UPDATE_PROFILE',
        entityType: 'User',
        entityId: user._id.toString(),
        details: { fullName: user.fullName },
      });

      res.json({
        user: {
          id: user._id.toString(),
          username: user.username,
          role: user.role,
          fullName: user.fullName,
          isActive: user.isActive,
          employeeRef: user.employeeRef ? user.employeeRef.toString() : null,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
