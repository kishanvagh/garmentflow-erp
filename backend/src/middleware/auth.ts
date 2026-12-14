import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '@garment/shared';
import { env } from '../config/env';
import { UserModel } from '../models/User';
import { getDatabaseHealth } from '../config/db';

export interface AuthenticatedUser {
  id: string;
  username: string;
  role: UserRole;
  fullName: string;
  employeeRef?: string | null;
  workerCode?: string | null;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

interface JwtPayload {
  sub: string;
  role: UserRole;
  username: string;
}

export async function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!getDatabaseHealth().connected) {
      res.status(503).json({
        error: 'Database connection unavailable. Please try again shortly.',
        code: 'DB_UNAVAILABLE',
      });
      return;
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'Invalid authentication token.', code: 'UNAUTHORIZED' });
      return;
    }

    const decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    const user = await UserModel.findById(decoded.sub).select('-passwordHash');
    if (!user) {
      res.status(401).json({ error: 'Account no longer exists.', code: 'UNAUTHORIZED' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({
        error: 'Your account has been deactivated. Contact administrator.',
        code: 'ACCOUNT_INACTIVE',
      });
      return;
    }

    req.user = {
      id: user._id.toString(),
      username: user.username,
      role: user.role,
      fullName: user.fullName,
      employeeRef: user.employeeRef ? user.employeeRef.toString() : null,
      workerCode: user.workerCode || null,
    };

    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      res.status(401).json({ error: 'Session expired. Please log in again.', code: 'TOKEN_EXPIRED' });
      return;
    }
    res.status(401).json({ error: 'Invalid or expired session.', code: 'UNAUTHORIZED' });
  }
}
