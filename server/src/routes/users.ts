import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { Permission, Role } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { pageArgs, paged, param, parse, optStr, phoneSchema } from '../lib/http.js';
import { badRequest } from '../lib/errors.js';
import { actor } from '../middleware/auth.js';
import { audit } from '../services/audit.js';
import { publicUser } from '../services/users.js';
import { createAccount } from '../services/accounts.js';

/** Super-admin user management. */
const router = Router();

router.get('/', async (req, res) => {
  const { skip, take, page, pageSize } = pageArgs(req.query);
  const q = parse(z.object({ search: optStr, role: z.enum(Role).optional(), palaceId: optStr, status: z.enum(['active', 'inactive']).optional() }), req.query);
  const where: Prisma.UserWhereInput = {
    ...(q.role ? { role: q.role } : {}),
    ...(q.palaceId ? { palaceId: q.palaceId } : {}),
    ...(q.status ? { isActive: q.status === 'active' } : {}),
    ...(q.search
      ? { OR: ['firstName', 'lastName', 'email', 'phone'].map((f) => ({ [f]: { contains: q.search, mode: 'insensitive' } })) }
      : {}),
  };
  const [items, total] = await Promise.all([
    prisma.user.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, include: { palace: true } }),
    prisma.user.count({ where }),
  ]);
  res.json(paged(items.map(publicUser), total, page, pageSize));
});

const createSchema = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  email: z.email().trim().toLowerCase(),
  phone: phoneSchema.optional(),
  role: z.enum(Role),
  palaceId: z.string().uuid().optional().nullable(),
  staffTitle: z.string().trim().max(80).optional().nullable(),
  permissions: z.array(z.enum(Permission)).optional(),
  password: z.string().min(8).max(128).optional(),
});

router.post('/', async (req, res) => {
  const body = parse(createSchema, req.body);
  const { user, inviteLink } = await createAccount(req, body);
  res.status(201).json({ user: publicUser(user), inviteLink });
});

router.patch('/:id', async (req, res) => {
  const id = param(req, 'id');
  const body = parse(
    z.object({
      role: z.enum(Role).optional(),
      palaceId: z.string().uuid().nullable().optional(),
      isActive: z.boolean().optional(),
      staffTitle: z.string().trim().max(80).nullable().optional(),
      permissions: z.array(z.enum(Permission)).optional(),
      phone: phoneSchema.optional(),
    }),
    req.body,
  );
  if (id === actor(req).id && (body.isActive === false || (body.role && body.role !== 'SUPER_ADMIN'))) {
    throw badRequest('You cannot deactivate or demote your own account');
  }
  const user = await prisma.user.update({ where: { id }, data: body, include: { palace: true } });
  if (body.isActive === false) await prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
  await audit(req, { action: 'USER_UPDATED', entityType: 'User', entityId: id, palaceId: user.palaceId, metadata: body });
  res.json(publicUser(user));
});

export default router;
