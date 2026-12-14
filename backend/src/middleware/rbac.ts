import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from './auth';

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({
      error: 'Access denied. Administrator permissions required.',
      code: 'FORBIDDEN_ADMIN_ONLY',
    });
    return;
  }
  next();
}

export function requireEmployee(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
    return;
  }
  if (req.user.role !== 'employee' || !req.user.employeeRef) {
    res.status(403).json({
      error: 'Access denied. Valid employee profile required.',
      code: 'FORBIDDEN_EMPLOYEE_ONLY',
    });
    return;
  }
  next();
}

export function requireMachineWorker(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
    return;
  }
  if (req.user.role !== 'machine_worker') {
    res.status(403).json({
      error: 'Access denied. Machine Worker credentials required.',
      code: 'FORBIDDEN_MACHINE_WORKER_ONLY',
    });
    return;
  }
  next();
}
