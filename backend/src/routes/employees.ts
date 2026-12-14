import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { authenticate, AuthenticatedRequest } from '../middleware/auth';
import { requireAdmin } from '../middleware/rbac';
import { validateBody } from '../middleware/validate';
import { EmployeeModel } from '../models/Employee';
import { UserModel } from '../models/User';
import { AttendanceModel } from '../models/Attendance';
import { logActivity } from '../services/activityLogService';

const router = Router();
router.use(authenticate, requireAdmin);

const createEmployeeSchema = z.object({
  employeeId: z.string().trim().min(1, 'Employee ID is required').max(40),
  fullName: z.string().trim().min(1, 'Full name is required').max(150),
  phone: z.string().trim().min(5, 'Phone number is required').max(30),
  username: z.string().trim().min(3, 'Username must be at least 3 characters').max(60),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  department: z.enum(['Designer', 'Machine Operator', 'Stitching Staff', 'Other Staff']),
  joiningDate: z.string().min(1, 'Joining date is required'),
  status: z.enum(['Active', 'Inactive']).optional().default('Active'),
  biometricId: z.string().trim().optional(),
});

const updateEmployeeSchema = z.object({
  employeeId: z.string().trim().min(1).max(40).optional(),
  fullName: z.string().trim().min(1).max(150).optional(),
  phone: z.string().trim().min(5).max(30).optional(),
  username: z.string().trim().min(3).max(60).optional(),
  department: z.enum(['Designer', 'Machine Operator', 'Stitching Staff', 'Other Staff']).optional(),
  joiningDate: z.string().optional(),
  status: z.enum(['Active', 'Inactive']).optional(),
  biometricId: z.string().trim().optional(),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, 'New password must be at least 6 characters'),
});

router.get('/', async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const department = String(req.query.department || '').trim();

    const query: Record<string, unknown> = {};
    if (search) {
      query.$or = [
        { fullName: { $regex: search, $options: 'i' } },
        { employeeId: { $regex: search, $options: 'i' } },
        { username: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }
    if (status === 'Active' || status === 'Inactive') query.status = status;
    if (
      ['Designer', 'Machine Operator', 'Stitching Staff', 'Other Staff'].includes(department)
    ) {
      query.department = department;
    }

    const employees = await EmployeeModel.find(query).sort({ createdAt: -1 });
    res.json({ employees });
  } catch (err) {
    next(err);
  }
});

router.post('/', validateBody(createEmployeeSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const payload = req.body as z.infer<typeof createEmployeeSchema>;
    const normalizedUsername = payload.username.toLowerCase();
    const normalizedEmpId = payload.employeeId.toUpperCase();

    const existingUser = await UserModel.findOne({ username: normalizedUsername });
    if (existingUser) {
      res.status(409).json({ error: 'Username is already taken.' });
      return;
    }

    const existingEmp = await EmployeeModel.findOne({ employeeId: normalizedEmpId });
    if (existingEmp) {
      res.status(409).json({ error: 'Employee ID is already assigned.' });
      return;
    }

    const passwordHash = await bcrypt.hash(payload.password, 12);

    const user = await UserModel.create({
      username: normalizedUsername,
      passwordHash,
      role: 'employee',
      fullName: payload.fullName,
      isActive: payload.status === 'Active',
    });

    try {
      const employee = await EmployeeModel.create({
        employeeId: normalizedEmpId,
        fullName: payload.fullName,
        phone: payload.phone,
        username: normalizedUsername,
        department: payload.department,
        joiningDate: new Date(payload.joiningDate),
        status: payload.status,
        userId: user._id,
        biometricId: payload.biometricId || undefined,
      });

      user.employeeRef = employee._id;
      await user.save();

      await logActivity({
        actor: req.user!,
        action: 'CREATE_EMPLOYEE',
        entityType: 'Employee',
        entityId: employee._id.toString(),
        details: { employeeId: employee.employeeId, department: employee.department },
      });

      res.status(201).json({ employee });
    } catch (empErr) {
      await UserModel.findByIdAndDelete(user._id);
      throw empErr;
    }
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const employee = await EmployeeModel.findById(req.params.id);
    if (!employee) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    const now = new Date();
    const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const recentAttendance = await AttendanceModel.find({
      employee: employee._id,
    })
      .sort({ dateKey: -1 })
      .limit(31);

    const monthRecords = recentAttendance.filter((r) => r.dateKey.startsWith(monthPrefix));

    res.json({
      employee,
      currentMonthSummary: {
        presentDays: monthRecords.filter((r) => r.status === 'Present').length,
        absentDays: monthRecords.filter((r) => r.status === 'Absent').length,
        halfDays: monthRecords.filter((r) => r.status === 'Half Day').length,
        lateDays: monthRecords.filter((r) => r.status === 'Late').length,
        totalWorkingHours:
          Math.round(monthRecords.reduce((s, r) => s + r.totalWorkingHours, 0) * 100) / 100,
      },
      recentAttendance,
    });
  } catch (err) {
    next(err);
  }
});

router.put(
  '/:id',
  validateBody(updateEmployeeSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = req.body as z.infer<typeof updateEmployeeSchema>;
      const employee = await EmployeeModel.findById(req.params.id);
      if (!employee) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      if (payload.employeeId) employee.employeeId = payload.employeeId.toUpperCase();
      if (payload.fullName) employee.fullName = payload.fullName;
      if (payload.phone) employee.phone = payload.phone;
      if (payload.username) employee.username = payload.username.toLowerCase();
      if (payload.department) employee.department = payload.department;
      if (payload.joiningDate) employee.joiningDate = new Date(payload.joiningDate);
      if (payload.status) employee.status = payload.status;
      if (payload.biometricId !== undefined) {
        employee.biometricId = payload.biometricId || undefined;
      }

      await employee.save();

      await UserModel.findByIdAndUpdate(employee.userId, {
        username: employee.username,
        fullName: employee.fullName,
        isActive: employee.status === 'Active',
      });

      await logActivity({
        actor: req.user!,
        action: 'UPDATE_EMPLOYEE',
        entityType: 'Employee',
        entityId: employee._id.toString(),
        details: { employeeId: employee.employeeId, status: employee.status },
      });

      res.json({ employee });
    } catch (err) {
      next(err);
    }
  }
);

router.patch('/:id/status', async (req: AuthenticatedRequest, res, next) => {
  try {
    const status = req.body.status === 'Inactive' ? 'Inactive' : 'Active';
    const employee = await EmployeeModel.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );
    if (!employee) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    await UserModel.findByIdAndUpdate(employee.userId, { isActive: status === 'Active' });

    await logActivity({
      actor: req.user!,
      action: status === 'Active' ? 'ACTIVATE_EMPLOYEE' : 'DEACTIVATE_EMPLOYEE',
      entityType: 'Employee',
      entityId: employee._id.toString(),
      details: { employeeId: employee.employeeId },
    });

    res.json({ employee });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/reset-password',
  validateBody(resetPasswordSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { newPassword } = req.body as z.infer<typeof resetPasswordSchema>;
      const employee = await EmployeeModel.findById(req.params.id);
      if (!employee) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      const passwordHash = await bcrypt.hash(newPassword, 12);
      await UserModel.findByIdAndUpdate(employee.userId, { passwordHash });

      await logActivity({
        actor: req.user!,
        action: 'RESET_EMPLOYEE_PASSWORD',
        entityType: 'Employee',
        entityId: employee._id.toString(),
        details: { employeeId: employee.employeeId },
      });

      res.json({ message: 'Employee password reset successfully.' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
