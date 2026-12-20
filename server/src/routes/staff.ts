import { Router } from 'express';
import { z } from 'zod';
import { Permission } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { pageArgs, paged, param, parse, optStr, phoneSchema } from '../lib/http.js';
import { badRequest, forbidden } from '../lib/errors.js';
import { actor, type Actor } from '../middleware/auth.js';
import { audit } from '../services/audit.js';
import { publicUser } from '../services/users.js';
import { createAccount } from '../services/accounts.js';

/** Palace staff management (chiefs, delegated staff managers, super admins). */
const router = Router();

function targetPalace(a: Actor, requested?: string | null): string {
  if (a.role === 'SUPER_ADMIN') {
    if (!requested) throw badRequest('palaceId is required');
    return requested;
  }
  return a.palaceId!;
}

router.get('/', async (req, res) => {
  const a = actor(req);
  const q = parse(z.object({ palaceId: optStr, search: optStr }), req.query);
  const where = {
    role: { in: ['CHIEF', 'PALACE_STAFF'] as ('CHIEF' | 'PALACE_STAFF')[] },
    ...(a.role === 'SUPER_ADMIN' ? (q.palaceId ? { palaceId: q.palaceId } : {}) : { palaceId: a.palaceId! }),
    ...(q.search ? { OR: ['firstName', 'lastName', 'email', 'staffTitle'].map((f) => ({ [f]: { contains: q.search, mode: 'insensitive' as const } })) } : {}),
  };
  const staff = await prisma.user.findMany({
    where,
    orderBy: [{ role: 'asc' }, { firstName: 'asc' }],
    include: { palace: true, _count: { select: { casesAssigned: true, summonsPrepared: true, summonsIssued: true } } },
  });
  res.json(staff.map((s) => ({ ...publicUser(s), _count: s._count })));
});

router.post('/', async (req, res) => {
  const a = actor(req);
  const body = parse(
    z.object({
      firstName: z.string().trim().min(1).max(60),
      lastName: z.string().trim().min(1).max(60),
      email: z.email().trim().toLowerCase(),
      phone: phoneSchema.optional(),
      staffTitle: z.string().trim().min(2).max(80),
      role: z.enum(['CHIEF', 'PALACE_STAFF']).default('PALACE_STAFF'),
      permissions: z.array(z.enum(Permission)).optional(),
      palaceId: z.string().uuid().optional(),
      password: z.string().min(8).max(128).optional(),
    }),
    req.body,
  );
  if (body.role === 'CHIEF' && a.role !== 'SUPER_ADMIN') throw forbidden('Only the super administrator can register chiefs');
  // Only someone who can issue summons may delegate that authority.
  if (body.permissions?.includes('SUMMONS_ISSUE') && a.role === 'PALACE_STAFF') throw forbidden('Only a chief can delegate summons-issuing authority');
  const { user, inviteLink } = await createAccount(req, { ...body, palaceId: targetPalace(a, body.palaceId) });
  res.status(201).json({ user: publicUser(user), inviteLink });
});

router.patch('/:id', async (req, res) => {
  const a = actor(req);
  const id = param(req, 'id');
  const body = parse(
    z.object({
      staffTitle: z.string().trim().min(2).max(80).optional(),
      permissions: z.array(z.enum(Permission)).optional(),
      isActive: z.boolean().optional(),
      phone: phoneSchema.optional(),
    }),
    req.body,
  );
  const target = await prisma.user.findUniqueOrThrow({ where: { id } });
  if (a.role !== 'SUPER_ADMIN' && target.palaceId !== a.palaceId) throw forbidden();
  if (target.role === 'CHIEF' && a.role !== 'SUPER_ADMIN' && a.id !== target.id) throw forbidden('Only the super administrator can modify a chief account');
  if (target.role !== 'CHIEF' && target.role !== 'PALACE_STAFF') throw badRequest('Not a staff account');
  if (id === a.id && body.isActive === false) throw badRequest('You cannot deactivate your own account');
  const granting = body.permissions?.includes('SUMMONS_ISSUE') && !target.permissions.includes('SUMMONS_ISSUE');
  if (granting && a.role === 'PALACE_STAFF') throw forbidden('Only a chief can delegate summons-issuing authority');
  if (body.permissions && a.role === 'PALACE_STAFF' && id === a.id) throw forbidden('You cannot change your own permissions');

  const updated = await prisma.user.update({ where: { id }, data: { ...body, ...(target.role === 'CHIEF' ? { permissions: undefined } : {}) }, include: { palace: true } });
  if (body.isActive === false) await prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
  await audit(req, {
    action: body.permissions ? 'STAFF_PERMISSIONS_UPDATED' : 'STAFF_UPDATED',
    entityType: 'User',
    entityId: id,
    palaceId: target.palaceId,
    metadata: { before: { permissions: target.permissions, isActive: target.isActive }, after: body },
  });
  res.json(publicUser(updated));
});

/** Staff activity tracking: their audit trail. */
router.get('/:id/activity', async (req, res) => {
  const a = actor(req);
  const id = param(req, 'id');
  const target = await prisma.user.findUniqueOrThrow({ where: { id } });
  if (a.role !== 'SUPER_ADMIN' && target.palaceId !== a.palaceId) throw forbidden();
  const { skip, take, page, pageSize } = pageArgs(req.query);
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({ where: { actorId: id }, orderBy: { createdAt: 'desc' }, skip, take }),
    prisma.auditLog.count({ where: { actorId: id } }),
  ]);
  res.json(paged(items, total, page, pageSize));
});

export default router;
