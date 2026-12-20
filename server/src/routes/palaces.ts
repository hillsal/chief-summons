import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { param, parse, optionalText } from '../lib/http.js';
import { audit } from '../services/audit.js';

/** Super-admin palace management. */
const router = Router();

const palaceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,12}$/, 'Code must be 2–12 letters/digits'),
  traditionalArea: z.string().trim().min(2).max(120),
  region: z.string().trim().min(2).max(80),
  address: optionalText(200),
  phone: optionalText(30),
  email: z.email().optional().nullable().or(z.literal('').transform(() => null)),
  description: optionalText(1000),
  isActive: z.boolean().optional(),
});

router.get('/', async (_req, res) => {
  const palaces = await prisma.palace.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { users: true, cases: true, summons: true } } },
  });
  res.json(palaces);
});

router.get('/:id', async (req, res) => {
  const palace = await prisma.palace.findUniqueOrThrow({
    where: { id: param(req, 'id') },
    include: {
      users: { where: { role: { in: ['CHIEF', 'PALACE_STAFF'] } }, select: { id: true, firstName: true, lastName: true, email: true, role: true, staffTitle: true, isActive: true } },
      _count: { select: { cases: true, summons: true, recommendations: true } },
    },
  });
  res.json(palace);
});

router.post('/', async (req, res) => {
  const body = parse(palaceSchema, req.body);
  const palace = await prisma.palace.create({ data: body });
  await audit(req, { action: 'PALACE_CREATED', entityType: 'Palace', entityId: palace.id, palaceId: palace.id, metadata: { name: palace.name } });
  res.status(201).json(palace);
});

router.patch('/:id', async (req, res) => {
  const body = parse(palaceSchema.partial().omit({ code: true }), req.body);
  const palace = await prisma.palace.update({ where: { id: param(req, 'id') }, data: body });
  await audit(req, { action: 'PALACE_UPDATED', entityType: 'Palace', entityId: palace.id, palaceId: palace.id, metadata: body });
  res.json(palace);
});

export default router;
