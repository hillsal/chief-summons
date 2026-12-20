import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { optStr, pageArgs, paged, parse } from '../lib/http.js';
import { actor } from '../middleware/auth.js';
import { userSummarySelect } from '../services/users.js';

const router = Router();

router.get('/', async (req, res) => {
  const a = actor(req);
  const { skip, take, page, pageSize } = pageArgs(req.query);
  const q = parse(z.object({ action: optStr, entityType: optStr, actorId: optStr, search: optStr, from: z.coerce.date().optional(), to: z.coerce.date().optional() }), req.query);
  const where: Prisma.AuditLogWhereInput = {
    ...(a.role === 'SUPER_ADMIN' ? {} : { palaceId: a.palaceId! }),
    ...(q.action ? { action: q.action } : {}),
    ...(q.entityType ? { entityType: q.entityType } : {}),
    ...(q.actorId ? { actorId: q.actorId } : {}),
    ...(q.search ? { OR: [{ action: { contains: q.search, mode: 'insensitive' } }, { entityId: { contains: q.search } }, { actor: { email: { contains: q.search, mode: 'insensitive' } } }] } : {}),
    ...(q.from || q.to ? { createdAt: { gte: q.from, lte: q.to } } : {}),
  };
  const [items, total, actions] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take, include: { actor: { select: userSummarySelect } } }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ distinct: ['action'], select: { action: true }, orderBy: { action: 'asc' } }),
  ]);
  res.json({ ...paged(items, total, page, pageSize), actions: actions.map((x) => x.action) });
});

export default router;
