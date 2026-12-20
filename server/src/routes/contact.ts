import { Router } from 'express';
import { z } from 'zod';
import { ContactStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { pageArgs, paged, param, parse } from '../lib/http.js';
import { notFound } from '../lib/errors.js';
import { actor } from '../middleware/auth.js';
import { palaceFilter } from '../services/access.js';
import { audit } from '../services/audit.js';

/** Palace inbox for "Contact the palace" messages. */
const router = Router();

router.get('/', async (req, res) => {
  const a = actor(req);
  const { skip, take, page, pageSize } = pageArgs(req.query);
  const { status } = parse(z.object({ status: z.enum(ContactStatus).optional() }), req.query);
  const where = { ...palaceFilter(a), ...(status ? { status } : {}) };
  const [items, total] = await Promise.all([
    prisma.contactMessage.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take, include: { palace: { select: { name: true } } } }),
    prisma.contactMessage.count({ where }),
  ]);
  res.json(paged(items, total, page, pageSize));
});

router.patch('/:id', async (req, res) => {
  const a = actor(req);
  const { status } = parse(z.object({ status: z.enum(ContactStatus) }), req.body);
  const msg = await prisma.contactMessage.findFirst({ where: { id: param(req, 'id'), ...palaceFilter(a) } });
  if (!msg) throw notFound('Message');
  const updated = await prisma.contactMessage.update({ where: { id: msg.id }, data: { status } });
  await audit(req, { action: 'CONTACT_MESSAGE_UPDATED', entityType: 'ContactMessage', entityId: msg.id, palaceId: msg.palaceId, metadata: { status } });
  res.json(updated);
});

export default router;
