import { Router } from 'express';
import { z } from 'zod';
import { NotificationChannel, NotificationStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { pageArgs, paged, param, parse } from '../lib/http.js';
import { actor, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', async (req, res) => {
  const a = actor(req);
  const { skip, take, page, pageSize } = pageArgs(req.query);
  const { unread } = parse(z.object({ unread: z.enum(['1']).optional() }), req.query);
  const where = { userId: a.id, channel: 'IN_APP' as const, ...(unread ? { readAt: null } : {}) };
  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId: a.id, channel: 'IN_APP', readAt: null } }),
  ]);
  res.json({ ...paged(items, total, page, pageSize), unreadCount });
});

router.post('/read-all', async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: actor(req).id, channel: 'IN_APP', readAt: null }, data: { readAt: new Date() } });
  res.json({ ok: true });
});

router.post('/:id/read', async (req, res) => {
  await prisma.notification.updateMany({ where: { id: param(req, 'id'), userId: actor(req).id }, data: { readAt: new Date() } });
  res.json({ ok: true });
});

/** Outbound delivery log (email / SMS / WhatsApp) for monitoring providers. */
router.get('/delivery-log', requireRole('SUPER_ADMIN'), async (req, res) => {
  const { skip, take, page, pageSize } = pageArgs(req.query);
  const q = parse(z.object({ channel: z.enum(NotificationChannel).optional(), status: z.enum(NotificationStatus).optional() }), req.query);
  const where = { channel: q.channel ?? { not: 'IN_APP' as const }, ...(q.status ? { status: q.status } : {}) };
  const [items, total] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
    prisma.notification.count({ where }),
  ]);
  res.json(paged(items, total, page, pageSize));
});

export default router;
