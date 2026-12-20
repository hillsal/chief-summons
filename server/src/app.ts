import express, { Router } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { clientOrigins, isProd } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { authenticate, requirePermission, requireRole } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import profileRoutes from './routes/profile.js';
import userRoutes from './routes/users.js';
import palaceRoutes from './routes/palaces.js';
import staffRoutes from './routes/staff.js';
import caseRoutes from './routes/cases.js';
import documentRoutes from './routes/documents.js';
import hearingRoutes from './routes/hearings.js';
import summonsRoutes from './routes/summons.js';
import recommendationRoutes from './routes/recommendations.js';
import notificationRoutes from './routes/notifications.js';
import dashboardRoutes from './routes/dashboard.js';
import reportRoutes from './routes/reports.js';
import auditRoutes from './routes/audit.js';
import contactRoutes from './routes/contact.js';
import settingsRoutes from './routes/settings.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: isProd
        ? { directives: { 'default-src': ["'self'"], 'img-src': ["'self'", 'data:', 'blob:'], 'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'], 'font-src': ["'self'", 'https://fonts.gstatic.com'], 'frame-src': ["'self'", 'blob:'], 'object-src': ["'self'", 'blob:'] } }
        : false,
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(cors({ origin: clientOrigins, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', rateLimit({ windowMs: 60_000, limit: isProd ? 300 : 5000, standardHeaders: 'draft-8', legacyHeaders: false }));

  app.get('/api/health', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);

  const api = Router();
  api.use(authenticate);
  api.use('/profile', profileRoutes);
  api.use('/users', requireRole('SUPER_ADMIN'), userRoutes);
  api.use('/palaces', requireRole('SUPER_ADMIN'), palaceRoutes);
  api.use('/staff', requirePermission('STAFF_MANAGE'), staffRoutes);
  api.use('/cases', caseRoutes);
  api.use('/documents', documentRoutes);
  api.use('/hearings', hearingRoutes);
  api.use('/summons', summonsRoutes);
  api.use('/recommendations', recommendationRoutes);
  api.use('/notifications', notificationRoutes);
  api.use('/dashboard', dashboardRoutes);
  api.use('/reports', requirePermission('REPORTS_VIEW'), reportRoutes);
  api.use('/audit', requireRole('SUPER_ADMIN', 'CHIEF'), auditRoutes);
  api.use('/contact', requireRole('SUPER_ADMIN', 'CHIEF', 'PALACE_STAFF'), contactRoutes);
  api.use('/settings', requireRole('SUPER_ADMIN'), settingsRoutes);
  app.use('/api', api);
  app.use('/api', notFoundHandler);

  // Serve the built React app in production (single-container deployment).
  const clientDist = path.resolve(process.cwd(), '../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist, { maxAge: '1h', index: false }));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
