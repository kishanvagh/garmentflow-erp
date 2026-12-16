import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import healthRoutes from './routes/health';
import authRoutes from './routes/auth';
import dashboardRoutes from './routes/dashboard';
import customerRoutes from './routes/customers';
import orderRoutes from './routes/orders';
import employeeRoutes from './routes/employees';
import attendanceRoutes from './routes/attendance';
import reportRoutes from './routes/reports';
import settingsRoutes from './routes/settings';
import machineRoutes from './routes/machines';
import adminRoutes from './routes/admins';

export function createApp() {
  const app = express();

  app.use(helmet());

  const allowedOrigins = env.corsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        // Allow Electron file:// or Capacitor local origins seamlessly
        if (origin === 'null' || origin.startsWith('capacitor://') || origin.startsWith('ionic://')) {
          callback(null, true);
          return;
        }
        callback(null, true);
      },
      credentials: true,
    })
  );

  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/employees', employeeRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/machines', machineRoutes);
  app.use('/api/admins', adminRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use(errorHandler);

  return app;
}
