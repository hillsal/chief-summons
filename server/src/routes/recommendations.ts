import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { RecommendationCategory, RecommendationStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { optStr, pageArgs, paged, param, parse } from '../lib/http.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { generateReference } from '../lib/references.js';
import { actor, requirePermission } from '../middleware/auth.js';
import { recommendationScope } from '../services/access.js';
import { audit } from '../services/audit.js';
import { notify, notifyPalaceOfficials } from '../services/notifications/index.js';
import { userSummarySelect } from '../services/users.js';

const router = Router();

router.get('/', async (req, res) => {
  const a = actor(req);
  const { skip, take, page, pageSize } = pageArgs(req.query);
  const q = parse(z.object({ search: optStr, status: z.enum(RecommendationStatus).optional(), category: z.enum(RecommendationCategory).optional(), palaceId: optStr }), req.query);
  const where: Prisma.RecommendationWhereInput = {
    AND: [
      recommendationScope(a),
      q.status ? { status: q.status } : {},
      q.category ? { category: q.category } : {},
      q.palaceId && a.role === 'SUPER_ADMIN' ? { palaceId: q.palaceId } : {},
      q.search ? { OR: [{ title: { contains: q.search, mode: 'insensitive' } }, { reference: { contains: q.search, mode: 'insensitive' } }, { description: { contains: q.search, mode: 'insensitive' } }] } : {},
    ],
  };
  const [items, total] = await Promise.all([
    prisma.recommendation.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: { palace: { select: { name: true } }, submittedBy: { select: userSummarySelect }, respondedBy: { select: userSummarySelect } },
    }),
    prisma.recommendation.count({ where }),
  ]);
  res.json(paged(items, total, page, pageSize));
});

router.post('/', async (req, res) => {
  const a = actor(req);
  const body = parse(
    z.object({
      palaceId: z.string().uuid(),
      category: z.enum(RecommendationCategory),
      title: z.string().trim().min(5).max(160),
      description: z.string().trim().min(20).max(5000),
    }),
    req.body,
  );
  const palace = await prisma.palace.findUnique({ where: { id: body.palaceId } });
  if (!palace?.isActive) throw badRequest('Selected palace is not available');
  const rec = await prisma.recommendation.create({
    data: { ...body, reference: await generateReference('REC', palace.code), submittedById: a.id },
  });
  await audit(req, { action: 'RECOMMENDATION_SUBMITTED', entityType: 'Recommendation', entityId: rec.id, palaceId: palace.id });
  void notifyPalaceOfficials(palace.id, { title: `New recommendation: ${rec.reference}`, body: rec.title, link: `/app/recommendations/${rec.id}`, channels: ['IN_APP'] }, { includeStaffWith: 'RECOMMENDATION_RESPOND' });
  res.status(201).json(rec);
});

router.get('/:id', async (req, res) => {
  const a = actor(req);
  const rec = await prisma.recommendation.findFirst({
    where: { AND: [{ id: param(req, 'id') }, recommendationScope(a)] },
    include: { palace: { select: { name: true } }, submittedBy: { select: userSummarySelect }, respondedBy: { select: userSummarySelect } },
  });
  if (!rec) throw notFound('Recommendation');
  res.json(rec);
});

router.post('/:id/respond', requirePermission('RECOMMENDATION_RESPOND'), async (req, res) => {
  const a = actor(req);
  const rec = await prisma.recommendation.findFirst({ where: { AND: [{ id: param(req, 'id') }, recommendationScope(a)] } });
  if (!rec) throw notFound('Recommendation');
  const body = parse(z.object({ status: z.enum(RecommendationStatus), response: z.string().trim().min(3).max(3000) }), req.body);
  if (body.status === 'PENDING') throw badRequest('Choose a review decision');
  if ((body.status === 'APPROVED' || body.status === 'REJECTED') && a.role === 'PALACE_STAFF' && !a.permissions.includes('RECOMMENDATION_RESPOND')) throw forbidden();
  const updated = await prisma.recommendation.update({
    where: { id: rec.id },
    data: { status: body.status, response: body.response, respondedById: a.id, respondedAt: new Date() },
  });
  await audit(req, { action: 'RECOMMENDATION_RESPONDED', entityType: 'Recommendation', entityId: rec.id, palaceId: rec.palaceId, metadata: { status: body.status } });
  void notify({
    userId: rec.submittedById,
    title: `Response to your recommendation ${rec.reference}`,
    body: `Your recommendation "${rec.title}" is now ${body.status.replace('_', ' ').toLowerCase()}.\n\n${body.response}`,
    link: `/app/recommendations/${rec.id}`,
  });
  res.json(updated);
});

export default router;
