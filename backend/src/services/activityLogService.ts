import mongoose from 'mongoose';
import { ActivityLogModel } from '../models/ActivityLog';
import { AuthenticatedUser } from '../middleware/auth';

export async function logActivity(params: {
  actor: AuthenticatedUser;
  action: string;
  entityType: string;
  entityId?: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    await ActivityLogModel.create({
      actorId: new mongoose.Types.ObjectId(params.actor.id),
      actorUsername: params.actor.username,
      actorRole: params.actor.role,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId || '',
      details: params.details || {},
    });
  } catch (err) {
    console.error('[ActivityLog] Failed to persist log:', err);
  }
}
