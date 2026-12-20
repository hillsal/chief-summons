import { Router } from 'express';
import { z } from 'zod';
import type { Prisma, SummonsStatus } from '@prisma/client';
import { SummonsStatus as SummonsStatusEnum } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { optionalText, optStr, pageArgs, paged, param, parse, phoneSchema } from '../lib/http.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { generateReference } from '../lib/references.js';
import { verificationCode } from '../lib/crypto.js';
import { actor, requirePermission, type Actor } from '../middleware/auth.js';
import { assertPalace, can, caseScope, isAdminOrOfficial, summonsScope } from '../services/access.js';
import { audit } from '../services/audit.js';
import { recordActivity } from '../services/activity.js';
import { notify, notifyPalaceOfficials } from '../services/notifications/index.js';
import { normalizePhone } from '../services/notifications/providers.js';
import { summonsPdf } from '../services/documents/pdf.js';
import { userSummarySelect } from '../services/users.js';

const router = Router();

const fmt = (d: Date) => d.toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' });
const ACTIVE: SummonsStatus[] = ['ISSUED', 'DELIVERED', 'ACKNOWLEDGED', 'RESCHEDULED'];

async function loadSummons(a: Actor, id: string) {
  const s = await prisma.summons.findFirst({ where: { AND: [{ id }, summonsScope(a)] }, include: { palace: true } });
  if (!s) throw notFound('Summons');
  return s;
}

/** Finds a registered community member matching the recipient's email or phone. */
async function matchRecipient(email?: string | null, phone?: string | null) {
  const or: Prisma.UserWhereInput[] = [];
  if (email) or.push({ email: email.toLowerCase() });
  if (phone) {
    const n = normalizePhone(phone);
    or.push({ phone }, { phone: `+${n}` }, { phone: n }, { phone: '0' + n.slice(3) });
  }
  if (!or.length) return null;
  return prisma.user.findFirst({ where: { role: 'COMMUNITY_MEMBER', isActive: true, OR: or } });
}

function notifyRecipient(s: { id: string; recipientUserId: string | null; recipientEmail: string | null; recipientPhone: string | null; reference: string }, title: string, body: string) {
  void notify({
    userId: s.recipientUserId,
    email: s.recipientEmail,
    phone: s.recipientPhone,
    title,
    body,
    link: s.recipientUserId ? `/app/summons/${s.id}` : `/verify?ref=${s.reference}`,
  });
}

// ─────────────── List ───────────────

router.get('/', async (req, res) => {
  const a = actor(req);
  const { skip, take, page, pageSize } = pageArgs(req.query);
  const q = parse(
    z.object({ search: optStr, status: z.enum(SummonsStatusEnum).optional(), palaceId: optStr, from: z.coerce.date().optional(), to: z.coerce.date().optional() }),
    req.query,
  );
  const where: Prisma.SummonsWhereInput = {
    AND: [
      summonsScope(a),
      q.status ? { status: q.status } : {},
      q.palaceId && a.role === 'SUPER_ADMIN' ? { palaceId: q.palaceId } : {},
      q.from || q.to ? { hearingDate: { gte: q.from, lte: q.to } } : {},
      q.search ? { OR: ['reference', 'recipientName', 'reason', 'recipientPhone'].map((f) => ({ [f]: { contains: q.search, mode: 'insensitive' as const } })) } : {},
    ],
  };
  const [items, total] = await Promise.all([
    prisma.summons.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: { palace: { select: { name: true, code: true } }, case: { select: { id: true, reference: true } }, preparedBy: { select: userSummarySelect } },
    }),
    prisma.summons.count({ where }),
  ]);
  res.json(paged(items, total, page, pageSize));
});

// ─────────────── Prepare (and optionally issue immediately) ───────────────

const baseSchema = z.object({
  caseId: z.string().uuid().optional().nullable(),
  palaceId: z.string().uuid().optional(),
  recipientName: z.string().trim().min(2).max(120),
  recipientPhone: phoneSchema.optional().nullable().or(z.literal('').transform(() => null)),
  recipientEmail: z.email().optional().nullable().or(z.literal('').transform(() => null)),
  recipientAddress: optionalText(200),
  reason: z.string().trim().min(10).max(3000),
  hearingDate: z.coerce.date(),
  location: z.string().trim().min(2).max(200),
});

router.post('/', requirePermission('SUMMONS_PREPARE'), async (req, res) => {
  const a = actor(req);
  const body = parse(baseSchema.extend({ issueNow: z.boolean().optional() }), req.body);
  if (body.hearingDate < new Date()) throw badRequest('Hearing date must be in the future');
  if (!body.recipientPhone && !body.recipientEmail && !body.recipientAddress) throw badRequest('Provide at least one way to reach the recipient (phone, email or address)');

  let palaceId: string;
  if (body.caseId) {
    const c = await prisma.case.findFirst({ where: { AND: [{ id: body.caseId }, caseScope(a)] } });
    if (!c) throw notFound('Case');
    palaceId = c.palaceId;
  } else if (a.role === 'SUPER_ADMIN') {
    if (!body.palaceId) throw badRequest('palaceId is required');
    palaceId = body.palaceId;
  } else {
    palaceId = a.palaceId!;
  }
  assertPalace(a, palaceId);
  const palace = await prisma.palace.findUniqueOrThrow({ where: { id: palaceId } });

  const issueNow = Boolean(body.issueNow) && can(a, 'SUMMONS_ISSUE');
  const recipient = await matchRecipient(body.recipientEmail, body.recipientPhone);
  const s = await prisma.summons.create({
    data: {
      reference: await generateReference('SUM', palace.code),
      verificationCode: verificationCode(),
      palaceId,
      caseId: body.caseId ?? null,
      recipientName: body.recipientName,
      recipientPhone: body.recipientPhone ?? null,
      recipientEmail: body.recipientEmail?.toLowerCase() ?? null,
      recipientAddress: body.recipientAddress,
      recipientUserId: recipient?.id ?? null,
      reason: body.reason,
      hearingDate: body.hearingDate,
      location: body.location,
      preparedById: a.id,
      ...(issueNow ? { status: 'ISSUED', issuedById: a.id, issuedAt: new Date() } : {}),
    },
  });
  await recordActivity({ summonsId: s.id, caseId: s.caseId, actorId: a.id, action: 'SUMMONS_PREPARED', description: `Summons ${s.reference} prepared for ${s.recipientName}`, isInternal: true });
  await audit(req, { action: 'SUMMONS_PREPARED', entityType: 'Summons', entityId: s.id, palaceId, metadata: { reference: s.reference } });

  if (issueNow) {
    await recordActivity({ summonsId: s.id, caseId: s.caseId, actorId: a.id, action: 'SUMMONS_ISSUED', description: `Summons ${s.reference} officially issued to ${s.recipientName}` });
    await audit(req, { action: 'SUMMONS_ISSUED', entityType: 'Summons', entityId: s.id, palaceId });
    notifyRecipient(s, `Official summons from ${palace.name}`, `You have been summoned to appear before ${palace.name}.\n\nReference: ${s.reference}\nDate: ${fmt(s.hearingDate)}\nLocation: ${s.location}\nReason: ${s.reason}\n\nPlease acknowledge receipt online.`);
  } else {
    void notifyPalaceOfficials(palaceId, { title: `Summons awaiting approval: ${s.reference}`, body: `Prepared by ${a.firstName} ${a.lastName} for ${s.recipientName}.`, link: `/app/summons/${s.id}` }, { includeStaffWith: 'SUMMONS_ISSUE' });
  }
  res.status(201).json(s);
});

// ─────────────── Detail ───────────────

router.get('/:id', async (req, res) => {
  const a = actor(req);
  let s = await loadSummons(a, param(req, 'id'));
  // Viewing an issued summons online counts as electronic delivery to the recipient.
  if (a.role === 'COMMUNITY_MEMBER' && s.recipientUserId === a.id && s.status === 'ISSUED') {
    s = await prisma.summons.update({ where: { id: s.id }, data: { status: 'DELIVERED', deliveredAt: new Date(), deliveryMethod: 'Viewed online by recipient' }, include: { palace: true } });
    await recordActivity({ summonsId: s.id, caseId: s.caseId, actorId: a.id, action: 'SUMMONS_DELIVERED', description: 'Summons viewed online by the recipient' });
  }
  const official = isAdminOrOfficial(a);
  const [preparedBy, issuedBy, kase, documents, activity] = await Promise.all([
    prisma.user.findUnique({ where: { id: s.preparedById }, select: userSummarySelect }),
    s.issuedById ? prisma.user.findUnique({ where: { id: s.issuedById }, select: userSummarySelect }) : null,
    s.caseId ? prisma.case.findUnique({ where: { id: s.caseId }, select: { id: true, reference: true, title: true, complainantId: true } }) : null,
    prisma.document.findMany({ where: { summonsId: s.id, ...(official ? {} : { OR: [{ uploadedById: a.id }, { category: 'OFFICIAL' }] }) }, orderBy: { createdAt: 'desc' }, include: { uploadedBy: { select: userSummarySelect } } }),
    prisma.activityEvent.findMany({ where: { summonsId: s.id, ...(official ? {} : { isInternal: false }) }, orderBy: { createdAt: 'desc' }, include: { actor: { select: userSummarySelect } } }),
  ]);
  res.json({
    ...s,
    verificationCode: official || s.recipientUserId === a.id ? s.verificationCode : undefined,
    preparedBy,
    issuedBy,
    case: kase && (official || kase.complainantId === a.id) ? kase : kase ? { id: null, reference: kase.reference, title: null } : null,
    documents,
    activity,
    can: {
      issue: s.status === 'PENDING' && can(a, 'SUMMONS_ISSUE'),
      edit: s.status === 'PENDING' && can(a, 'SUMMONS_PREPARE'),
      deliver: s.status === 'ISSUED' && can(a, 'SUMMONS_PREPARE'),
      acknowledge: ['ISSUED', 'DELIVERED', 'RESCHEDULED'].includes(s.status) && (s.recipientUserId === a.id || can(a, 'SUMMONS_PREPARE')),
      respond: ACTIVE.includes(s.status) && s.recipientUserId === a.id,
      reschedule: ACTIVE.includes(s.status) && (can(a, 'SUMMONS_ISSUE') || can(a, 'HEARING_MANAGE')),
      close: s.status !== 'CLOSED' && s.status !== 'PENDING' && (can(a, 'SUMMONS_ISSUE') || can(a, 'HEARING_MANAGE')),
    },
  });
});

// ─────────────── Edit draft ───────────────

router.patch('/:id', requirePermission('SUMMONS_PREPARE'), async (req, res) => {
  const a = actor(req);
  const s = await loadSummons(a, param(req, 'id'));
  if (s.status !== 'PENDING') throw badRequest('Only summons awaiting approval can be edited');
  const body = parse(baseSchema.omit({ caseId: true, palaceId: true }).partial(), req.body);
  if (body.hearingDate && body.hearingDate < new Date()) throw badRequest('Hearing date must be in the future');
  const recipient = body.recipientEmail !== undefined || body.recipientPhone !== undefined
    ? await matchRecipient(body.recipientEmail ?? s.recipientEmail, body.recipientPhone ?? s.recipientPhone)
    : undefined;
  const updated = await prisma.summons.update({ where: { id: s.id }, data: { ...body, ...(recipient !== undefined ? { recipientUserId: recipient?.id ?? null } : {}) } });
  await recordActivity({ summonsId: s.id, actorId: a.id, action: 'SUMMONS_EDITED', description: 'Draft summons edited', isInternal: true });
  await audit(req, { action: 'SUMMONS_EDITED', entityType: 'Summons', entityId: s.id, palaceId: s.palaceId, metadata: { fields: Object.keys(body) } });
  res.json(updated);
});

// ─────────────── Approve & issue (chief or delegated officer only) ───────────────

router.post('/:id/issue', requirePermission('SUMMONS_ISSUE'), async (req, res) => {
  const a = actor(req);
  const s = await loadSummons(a, param(req, 'id'));
  if (s.status !== 'PENDING') throw badRequest('Only pending summons can be issued');
  if (s.hearingDate < new Date()) throw badRequest('The hearing date has passed. Edit the draft before issuing.');
  const updated = await prisma.summons.update({ where: { id: s.id }, data: { status: 'ISSUED', issuedById: a.id, issuedAt: new Date() } });
  await recordActivity({ summonsId: s.id, caseId: s.caseId, actorId: a.id, action: 'SUMMONS_ISSUED', description: `Summons approved and issued by ${a.firstName} ${a.lastName}${a.staffTitle ? ` (${a.staffTitle})` : ''}` });
  await audit(req, { action: 'SUMMONS_ISSUED', entityType: 'Summons', entityId: s.id, palaceId: s.palaceId, metadata: { reference: s.reference } });
  notifyRecipient(s, `Official summons from ${s.palace.name}`, `You have been summoned to appear before ${s.palace.name}.\n\nReference: ${s.reference}\nDate: ${fmt(s.hearingDate)}\nLocation: ${s.location}\nReason: ${s.reason}\n\nPlease acknowledge receipt online.`);
  if (s.preparedById !== a.id) void notify({ userId: s.preparedById, title: `Summons ${s.reference} issued`, body: `Approved by ${a.firstName} ${a.lastName}.`, link: `/app/summons/${s.id}`, channels: ['IN_APP'] });
  res.json(updated);
});

router.post('/:id/reject', requirePermission('SUMMONS_ISSUE'), async (req, res) => {
  const a = actor(req);
  const s = await loadSummons(a, param(req, 'id'));
  if (s.status !== 'PENDING') throw badRequest('Only pending summons can be rejected');
  const { reason } = parse(z.object({ reason: z.string().trim().min(3).max(1000) }), req.body);
  const updated = await prisma.summons.update({ where: { id: s.id }, data: { status: 'CLOSED', closedAt: new Date(), closingNote: `Not approved: ${reason}` } });
  await recordActivity({ summonsId: s.id, caseId: s.caseId, actorId: a.id, action: 'SUMMONS_REJECTED', description: `Draft not approved: ${reason}`, isInternal: true });
  await audit(req, { action: 'SUMMONS_REJECTED', entityType: 'Summons', entityId: s.id, palaceId: s.palaceId, metadata: { reason } });
  void notify({ userId: s.preparedById, title: `Summons ${s.reference} not approved`, body: reason, link: `/app/summons/${s.id}`, channels: ['IN_APP', 'EMAIL'] });
  res.json(updated);
});

// ─────────────── Delivery & acknowledgement ───────────────

router.post('/:id/deliver', requirePermission('SUMMONS_PREPARE'), async (req, res) => {
  const a = actor(req);
  const s = await loadSummons(a, param(req, 'id'));
  if (s.status !== 'ISSUED') throw badRequest('Only issued summons can be marked as delivered');
  const { method, note } = parse(z.object({ method: z.string().trim().min(2).max(80), note: optionalText(500) }), req.body);
  const updated = await prisma.summons.update({ where: { id: s.id }, data: { status: 'DELIVERED', deliveredAt: new Date(), deliveryMethod: method } });
  await recordActivity({ summonsId: s.id, caseId: s.caseId, actorId: a.id, action: 'SUMMONS_DELIVERED', description: `Delivered (${method})${note ? `: ${note}` : ''}` });
  await audit(req, { action: 'SUMMONS_DELIVERED', entityType: 'Summons', entityId: s.id, palaceId: s.palaceId, metadata: { method } });
  res.json(updated);
});

router.post('/:id/acknowledge', async (req, res) => {
  const a = actor(req);
  const s = await loadSummons(a, param(req, 'id'));
  const isRecipient = s.recipientUserId === a.id;
  if (!isRecipient && !can(a, 'SUMMONS_PREPARE')) throw forbidden();
  if (!['ISSUED', 'DELIVERED', 'RESCHEDULED'].includes(s.status)) throw badRequest('This summons cannot be acknowledged in its current state');
  const { response } = parse(z.object({ response: optionalText(2000) }), req.body ?? {});
  const updated = await prisma.summons.update({
    where: { id: s.id },
    data: { status: 'ACKNOWLEDGED', acknowledgedAt: new Date(), deliveredAt: s.deliveredAt ?? new Date(), ...(response ? { recipientResponse: response } : {}) },
  });
  await recordActivity({
    summonsId: s.id,
    caseId: s.caseId,
    actorId: a.id,
    action: 'SUMMONS_ACKNOWLEDGED',
    description: isRecipient ? `Acknowledged online by the recipient${response ? `: "${response}"` : ''}` : `Acknowledgement recorded by ${a.firstName} ${a.lastName}`,
  });
  await audit(req, { action: 'SUMMONS_ACKNOWLEDGED', entityType: 'Summons', entityId: s.id, palaceId: s.palaceId });
  if (isRecipient) {
    void notifyPalaceOfficials(s.palaceId, { title: `Summons ${s.reference} acknowledged`, body: `${s.recipientName} acknowledged the summons.${response ? ` Response: ${response}` : ''}`, link: `/app/summons/${s.id}`, channels: ['IN_APP'] });
    void notify({ userId: s.preparedById, title: `Summons ${s.reference} acknowledged`, body: `${s.recipientName} acknowledged the summons.`, link: `/app/summons/${s.id}`, channels: ['IN_APP'] });
  }
  res.json(updated);
});

router.post('/:id/respond', async (req, res) => {
  const a = actor(req);
  const s = await loadSummons(a, param(req, 'id'));
  if (s.recipientUserId !== a.id) throw forbidden('Only the summoned person can respond');
  if (!ACTIVE.includes(s.status)) throw badRequest('This summons is not active');
  const { response } = parse(z.object({ response: z.string().trim().min(3).max(2000) }), req.body);
  const updated = await prisma.summons.update({ where: { id: s.id }, data: { recipientResponse: response } });
  await recordActivity({ summonsId: s.id, caseId: s.caseId, actorId: a.id, action: 'RECIPIENT_RESPONSE', description: `Response from recipient: "${response}"` });
  await audit(req, { action: 'SUMMONS_RESPONSE', entityType: 'Summons', entityId: s.id, palaceId: s.palaceId });
  void notify({ userId: s.preparedById, title: `Response to summons ${s.reference}`, body: `${s.recipientName}: ${response}`, link: `/app/summons/${s.id}`, channels: ['IN_APP', 'EMAIL'] });
  void notifyPalaceOfficials(s.palaceId, { title: `Response to summons ${s.reference}`, body: `${s.recipientName}: ${response}`, link: `/app/summons/${s.id}`, channels: ['IN_APP'] });
  res.json(updated);
});

// ─────────────── Reschedule & close ───────────────

router.post('/:id/reschedule', requirePermission('SUMMONS_ISSUE', 'HEARING_MANAGE'), async (req, res) => {
  const a = actor(req);
  const s = await loadSummons(a, param(req, 'id'));
  if (!ACTIVE.includes(s.status)) throw badRequest('Only active summons can be rescheduled');
  const body = parse(z.object({ hearingDate: z.coerce.date(), location: z.string().trim().min(2).max(200).optional(), reason: z.string().trim().min(3).max(500) }), req.body);
  if (body.hearingDate < new Date()) throw badRequest('New date must be in the future');
  const updated = await prisma.summons.update({
    where: { id: s.id },
    data: { status: 'RESCHEDULED', previousHearingDate: s.hearingDate, hearingDate: body.hearingDate, location: body.location ?? s.location, rescheduleReason: body.reason, acknowledgedAt: null },
  });
  await recordActivity({ summonsId: s.id, caseId: s.caseId, actorId: a.id, action: 'SUMMONS_RESCHEDULED', description: `Rescheduled from ${fmt(s.hearingDate)} to ${fmt(updated.hearingDate)}: ${body.reason}` });
  await audit(req, { action: 'SUMMONS_RESCHEDULED', entityType: 'Summons', entityId: s.id, palaceId: s.palaceId, metadata: { from: s.hearingDate, to: updated.hearingDate } });
  notifyRecipient(s, `Summons ${s.reference} rescheduled`, `Your appearance before ${s.palace.name} has been rescheduled.\n\nNew date: ${fmt(updated.hearingDate)}\nLocation: ${updated.location}\nReason: ${body.reason}\n\nPlease acknowledge the new date online.`);
  res.json(updated);
});

router.post('/:id/close', requirePermission('SUMMONS_ISSUE', 'HEARING_MANAGE'), async (req, res) => {
  const a = actor(req);
  const s = await loadSummons(a, param(req, 'id'));
  if (s.status === 'CLOSED' || s.status === 'PENDING') throw badRequest('This summons cannot be closed');
  const { note } = parse(z.object({ note: z.string().trim().min(3).max(1000) }), req.body);
  const updated = await prisma.summons.update({ where: { id: s.id }, data: { status: 'CLOSED', closedAt: new Date(), closingNote: note } });
  await recordActivity({ summonsId: s.id, caseId: s.caseId, actorId: a.id, action: 'SUMMONS_CLOSED', description: `Summons closed: ${note}` });
  await audit(req, { action: 'SUMMONS_CLOSED', entityType: 'Summons', entityId: s.id, palaceId: s.palaceId });
  if (s.recipientUserId) void notify({ userId: s.recipientUserId, title: `Summons ${s.reference} closed`, body: note, link: `/app/summons/${s.id}`, channels: ['IN_APP'] });
  res.json(updated);
});

// ─────────────── PDF ───────────────

router.get('/:id/pdf', async (req, res) => {
  const a = actor(req);
  const s = await loadSummons(a, param(req, 'id'));
  const full = await prisma.summons.findUniqueOrThrow({
    where: { id: s.id },
    include: { palace: true, issuedBy: { select: { firstName: true, lastName: true, staffTitle: true, role: true } }, case: { select: { reference: true } } },
  });
  const pdf = await summonsPdf(full);
  await audit(req, { action: 'SUMMONS_PDF_GENERATED', entityType: 'Summons', entityId: s.id, palaceId: s.palaceId });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="${s.reference}.pdf"`);
  res.send(pdf);
});

export default router;
