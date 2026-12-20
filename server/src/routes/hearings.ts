import { Router } from 'express';
import { z } from 'zod';
import { HearingStatus, CaseStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { optionalText, param, parse } from '../lib/http.js';
import { badRequest, notFound } from '../lib/errors.js';
import { encrypt } from '../lib/crypto.js';
import { actor, requirePermission, type Actor } from '../middleware/auth.js';
import { caseScope } from '../services/access.js';
import { audit } from '../services/audit.js';
import { recordActivity } from '../services/activity.js';
import { notify } from '../services/notifications/index.js';
import { loadCase } from './cases.js';

const router = Router();

const fmt = (d: Date) => d.toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' });

async function loadHearing(a: Actor, id: string) {
  const h = await prisma.hearing.findUnique({ where: { id }, include: { case: { include: { palace: true } } } });
  if (!h) throw notFound('Hearing');
  await loadCase(a, h.caseId); // enforces visibility
  return h;
}

type CaseLike = { id: string; reference: string; complainantId: string | null; complainantPhone: string | null; complainantEmail: string | null; respondentPhone: string | null; respondentEmail: string | null };

function notifyParties(c: CaseLike, title: string, body: string) {
  if (c.complainantId) void notify({ userId: c.complainantId, title, body, link: `/app/cases/${c.id}` });
  else void notify({ phone: c.complainantPhone, email: c.complainantEmail, title, body });
  if (c.respondentPhone || c.respondentEmail) void notify({ phone: c.respondentPhone, email: c.respondentEmail, title, body });
}

router.get('/', async (req, res) => {
  const a = actor(req);
  const q = parse(
    z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional(), status: z.enum(HearingStatus).optional(), upcoming: z.enum(['1']).optional() }),
    req.query,
  );
  const from = q.upcoming ? new Date() : q.from;
  const hearings = await prisma.hearing.findMany({
    where: {
      case: caseScope(a),
      ...(from || q.to ? { scheduledAt: { gte: from, lte: q.to } } : {}),
      ...(q.status ? { status: q.status } : q.upcoming ? { status: { in: ['SCHEDULED', 'RESCHEDULED'] } } : {}),
    },
    orderBy: { scheduledAt: 'asc' },
    take: 200,
    include: { case: { select: { id: true, reference: true, title: true, type: true, complainantName: true, respondentName: true, palace: { select: { name: true } } } } },
  });
  res.json(hearings.map(({ outcomeNotesEnc: _n, ...h }) => h));
});

router.post('/', requirePermission('HEARING_MANAGE'), async (req, res) => {
  const a = actor(req);
  const body = parse(z.object({ caseId: z.string().uuid(), scheduledAt: z.coerce.date(), location: z.string().trim().min(2).max(200) }), req.body);
  if (body.scheduledAt < new Date()) throw badRequest('Hearing date must be in the future');
  const c = await loadCase(a, body.caseId);
  if (['REJECTED', 'CLOSED', 'SUBMITTED', 'UNDER_REVIEW'].includes(c.status)) throw badRequest('The case must be accepted before a hearing can be scheduled');
  const h = await prisma.hearing.create({ data: { caseId: c.id, scheduledAt: body.scheduledAt, location: body.location, createdById: a.id } });
  if (c.status === 'ACCEPTED' || c.status === 'IN_MEDIATION') await prisma.case.update({ where: { id: c.id }, data: { status: 'HEARING_SCHEDULED' } });
  await recordActivity({ caseId: c.id, actorId: a.id, action: 'HEARING_SCHEDULED', description: `Hearing scheduled for ${fmt(h.scheduledAt)} at ${h.location}` });
  await audit(req, { action: 'HEARING_SCHEDULED', entityType: 'Hearing', entityId: h.id, palaceId: c.palaceId });
  notifyParties(c, `Hearing scheduled: ${c.reference}`, `A hearing for case ${c.reference} ("${c.title}") has been scheduled at ${c.palace.name}.\n\nDate: ${fmt(h.scheduledAt)}\nLocation: ${h.location}`);
  res.status(201).json(h);
});

router.post('/:id/reschedule', requirePermission('HEARING_MANAGE'), async (req, res) => {
  const a = actor(req);
  const h = await loadHearing(a, param(req, 'id'));
  const body = parse(z.object({ scheduledAt: z.coerce.date(), location: z.string().trim().min(2).max(200).optional(), reason: z.string().trim().min(3).max(500) }), req.body);
  if (!['SCHEDULED', 'RESCHEDULED', 'ADJOURNED'].includes(h.status)) throw badRequest('Only upcoming or adjourned hearings can be rescheduled');
  if (body.scheduledAt < new Date()) throw badRequest('New date must be in the future');
  const updated = await prisma.hearing.update({
    where: { id: h.id },
    data: { scheduledAt: body.scheduledAt, location: body.location ?? h.location, previousScheduledAt: h.scheduledAt, rescheduleReason: body.reason, status: 'RESCHEDULED' },
  });
  await recordActivity({ caseId: h.caseId, actorId: a.id, action: 'HEARING_RESCHEDULED', description: `Hearing rescheduled from ${fmt(h.scheduledAt)} to ${fmt(updated.scheduledAt)}: ${body.reason}` });
  await audit(req, { action: 'HEARING_RESCHEDULED', entityType: 'Hearing', entityId: h.id, palaceId: h.case.palaceId, metadata: { from: h.scheduledAt, to: updated.scheduledAt } });
  notifyParties(h.case, `Hearing rescheduled: ${h.case.reference}`, `The hearing for case ${h.case.reference} has been rescheduled.\n\nNew date: ${fmt(updated.scheduledAt)}\nLocation: ${updated.location}\nReason: ${body.reason}`);
  res.json(updated);
});

router.post('/:id/outcome', requirePermission('HEARING_MANAGE'), async (req, res) => {
  const a = actor(req);
  const h = await loadHearing(a, param(req, 'id'));
  const body = parse(
    z.object({
      status: z.enum(['HELD', 'ADJOURNED', 'CANCELLED']),
      outcome: z.string().trim().min(3).max(1000),
      notes: optionalText(10000),
      caseStatus: z.enum([CaseStatus.IN_MEDIATION, CaseStatus.RESOLVED, CaseStatus.ACCEPTED]).optional(),
    }),
    req.body,
  );
  const updated = await prisma.hearing.update({
    where: { id: h.id },
    data: { status: body.status, outcome: body.outcome, outcomeNotesEnc: body.notes ? encrypt(body.notes) : null },
  });
  if (body.caseStatus) {
    await prisma.case.update({ where: { id: h.caseId }, data: { status: body.caseStatus, ...(body.caseStatus === 'RESOLVED' ? { resolvedAt: new Date() } : {}) } });
  }
  await recordActivity({ caseId: h.caseId, actorId: a.id, action: 'HEARING_OUTCOME', description: `Hearing ${body.status.toLowerCase()}: ${body.outcome}${body.caseStatus ? ` (case now ${body.caseStatus.replace('_', ' ').toLowerCase()})` : ''}` });
  await audit(req, { action: 'HEARING_OUTCOME_RECORDED', entityType: 'Hearing', entityId: h.id, palaceId: h.case.palaceId, metadata: { status: body.status, caseStatus: body.caseStatus } });
  notifyParties(h.case, `Hearing outcome: ${h.case.reference}`, `Outcome of the hearing on ${fmt(h.scheduledAt)}: ${body.outcome}`);
  const { outcomeNotesEnc: _n, ...rest } = updated;
  res.json(rest);
});

export default router;
