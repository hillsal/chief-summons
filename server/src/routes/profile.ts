import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { parse, phoneSchema } from '../lib/http.js';
import { encrypt } from '../lib/crypto.js';
import { actor } from '../middleware/auth.js';
import { audit } from '../services/audit.js';
import { publicUser } from '../services/users.js';

const router = Router();

router.get('/', async (req, res) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: actor(req).id }, include: { palace: true } });
  res.json(publicUser(u));
});

router.patch('/', async (req, res) => {
  const body = parse(
    z.object({
      firstName: z.string().trim().min(1).max(60).optional(),
      lastName: z.string().trim().min(1).max(60).optional(),
      phone: phoneSchema.optional(),
      address: z.string().trim().max(200).optional(),
      nationalId: z.string().trim().max(40).optional(),
      notifyEmail: z.boolean().optional(),
      notifySms: z.boolean().optional(),
      notifyWhatsapp: z.boolean().optional(),
    }),
    req.body,
  );
  const { nationalId, ...rest } = body;
  const u = await prisma.user.update({
    where: { id: actor(req).id },
    data: { ...rest, ...(nationalId !== undefined ? { nationalIdEnc: nationalId ? encrypt(nationalId) : null } : {}) },
    include: { palace: true },
  });
  await audit(req, { action: 'PROFILE_UPDATED', entityType: 'User', entityId: u.id, metadata: { fields: Object.keys(body) } });
  res.json(publicUser(u));
});

export default router;
