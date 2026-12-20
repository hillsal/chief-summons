import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { actor } from '../middleware/auth.js';
import { caseScope, summonsScope, recommendationScope } from '../services/access.js';
import { userSummarySelect } from '../services/users.js';

const router = Router();

router.get('/', async (req, res) => {
  const a = actor(req);
  const cs = caseScope(a);
  const ss = summonsScope(a);
  const now = new Date();
  const upcomingHearings = prisma.hearing.findMany({
    where: { case: cs, scheduledAt: { gte: now }, status: { in: ['SCHEDULED', 'RESCHEDULED'] } },
    orderBy: { scheduledAt: 'asc' },
    take: 6,
    select: { id: true, scheduledAt: true, location: true, status: true, case: { select: { id: true, reference: true, title: true } } },
  });

  if (a.role === 'COMMUNITY_MEMBER') {
    const [myCases, openCases, resolvedCases, summonsReceived, awaitingAck, myRecommendations, hearings, recentCases, recentSummons] = await Promise.all([
      prisma.case.count({ where: cs }),
      prisma.case.count({ where: { ...cs, status: { notIn: ['RESOLVED', 'CLOSED', 'REJECTED'] } } }),
      prisma.case.count({ where: { ...cs, status: { in: ['RESOLVED', 'CLOSED'] } } }),
      prisma.summons.count({ where: ss }),
      prisma.summons.count({ where: { ...ss, status: { in: ['ISSUED', 'DELIVERED', 'RESCHEDULED'] } } }),
      prisma.recommendation.count({ where: recommendationScope(a) }),
      upcomingHearings,
      prisma.case.findMany({ where: cs, orderBy: { updatedAt: 'desc' }, take: 5, select: { id: true, reference: true, title: true, status: true, type: true, updatedAt: true } }),
      prisma.summons.findMany({ where: ss, orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, reference: true, status: true, hearingDate: true, location: true, palace: { select: { name: true } } } }),
    ]);
    return res.json({ kind: 'community', stats: { myCases, openCases, resolvedCases, summonsReceived, awaitingAck, myRecommendations }, upcomingHearings: hearings, recentCases, recentSummons });
  }

  const palaceId = a.role === 'SUPER_ADMIN' ? null : a.palaceId;
  const userPalace = palaceId ? { palaceId } : {};
  const caseFilterSql = palaceId ? Prisma.sql`AND "palaceId" = ${palaceId}` : Prisma.empty;

  const [
    totalUsers, totalChiefs, totalStaff, totalPalaces, totalCases, pendingCases, completedCases, issuedSummons, pendingSummons,
    pendingRecommendations, upcomingCount, hearings, byStatus, byType, summonsByStatus, monthly, recentActivity, palaceBreakdown, unassigned,
  ] = await Promise.all([
    palaceId ? prisma.user.count({ where: { role: 'COMMUNITY_MEMBER' } }) : prisma.user.count(),
    prisma.user.count({ where: { role: 'CHIEF', ...userPalace } }),
    prisma.user.count({ where: { role: 'PALACE_STAFF', ...userPalace } }),
    palaceId ? Promise.resolve(1) : prisma.palace.count(),
    prisma.case.count({ where: cs }),
    prisma.case.count({ where: { ...cs, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } } }),
    prisma.case.count({ where: { ...cs, status: { in: ['RESOLVED', 'CLOSED'] } } }),
    prisma.summons.count({ where: { ...ss, status: { in: ['ISSUED', 'DELIVERED', 'ACKNOWLEDGED', 'RESCHEDULED'] } } }),
    prisma.summons.count({ where: { ...ss, status: 'PENDING' } }),
    prisma.recommendation.count({ where: { ...recommendationScope(a), status: { in: ['PENDING', 'UNDER_REVIEW'] } } }),
    prisma.hearing.count({ where: { case: cs, scheduledAt: { gte: now }, status: { in: ['SCHEDULED', 'RESCHEDULED'] } } }),
    upcomingHearings,
    prisma.case.groupBy({ by: ['status'], where: cs, _count: { _all: true } }),
    prisma.case.groupBy({ by: ['type'], where: cs, _count: { _all: true } }),
    prisma.summons.groupBy({ by: ['status'], where: ss, _count: { _all: true } }),
    prisma.$queryRaw<{ month: Date; submitted: bigint; resolved: bigint }[]>`
      WITH months AS (
        SELECT generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') AS month
      )
      SELECT m.month,
        (SELECT count(*) FROM "Case" c WHERE date_trunc('month', c."createdAt") = m.month ${caseFilterSql}) AS submitted,
        (SELECT count(*) FROM "Case" c WHERE c."resolvedAt" IS NOT NULL AND date_trunc('month', c."resolvedAt") = m.month ${caseFilterSql}) AS resolved
      FROM months m ORDER BY m.month`,
    prisma.activityEvent.findMany({
      where: { OR: [{ case: cs }, { summons: ss }] },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: { actor: { select: userSummarySelect }, case: { select: { id: true, reference: true } }, summons: { select: { id: true, reference: true } } },
    }),
    palaceId
      ? Promise.resolve([])
      : prisma.palace.findMany({ select: { id: true, name: true, code: true, _count: { select: { cases: true, summons: true, users: true } } }, orderBy: { name: 'asc' } }),
    prisma.case.count({ where: { ...cs, assignedToId: null, status: { notIn: ['RESOLVED', 'CLOSED', 'REJECTED'] } } }),
  ]);

  res.json({
    kind: 'official',
    stats: { totalUsers, totalChiefs, totalStaff, totalPalaces, totalCases, pendingCases, completedCases, issuedSummons, pendingSummons, pendingRecommendations, upcomingHearings: upcomingCount, unassignedCases: unassigned },
    charts: {
      casesByStatus: byStatus.map((r) => ({ status: r.status, count: r._count._all })),
      casesByType: byType.map((r) => ({ type: r.type, count: r._count._all })),
      summonsByStatus: summonsByStatus.map((r) => ({ status: r.status, count: r._count._all })),
      monthly: monthly.map((m) => ({ month: m.month.toISOString().slice(0, 7), submitted: Number(m.submitted), resolved: Number(m.resolved) })),
      palaceBreakdown: palaceBreakdown.map((p) => ({ name: p.name, code: p.code, cases: p._count.cases, summons: p._count.summons, users: p._count.users })),
    },
    upcomingHearings: hearings,
    recentActivity,
  });
});

export default router;
