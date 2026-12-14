import { Router } from 'express';
import { getDatabaseHealth } from '../config/db';

const router = Router();

router.get('/', (_req, res) => {
  const db = getDatabaseHealth();
  res.status(db.connected ? 200 : 503).json({
    status: db.connected ? 'ok' : 'degraded',
    service: 'garment-management-api',
    timestamp: new Date().toISOString(),
    database: db,
  });
});

export default router;
