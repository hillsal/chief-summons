import { Router } from 'express';
import { z } from 'zod';
import type { CaseStatus, Prisma } from '@prisma/client';
import { CasePriority, CaseStatus as CaseStatusEnum, CaseType, PartyRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { optionalText, optStr, pageArgs, paged, param, parse, phoneSchema } from '../lib/http.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { decrypt, encrypt } from '../lib/crypto.js';
import { generateReference } from '../lib/references.js';
import { actor, requirePermission, type Actor } from '../middleware/auth.js';
import { assertPalace, can, caseScope, isAdminOrOfficial } from '../services/access.js';
import { audit } from '../services/audit.js';
import { recordActivity } from '../services/activity.js';
import { notify, notifyPalaceOfficials } from '../services/notifications/index.js';
import { userSummarySelect } from '../services/users.js';

const router = Router();

const TYPE_LABEL: Record<CaseType, string> = {
  COMPLAINT: 'Complaint',
  COMMUNITY_DISPUTE: 'Community dispute',
  LAND_DISPUTE: 'Land dispute',
  FAMILY_DISPUTE: 'Family dispute',
  PROPERTY_DISPUTE: 'Property dispute',
  MEDIATION_REQUEST: 'Mediation request',
  PETITION: 'Petition',
  CHIEF_INTERVENTION: 'Request for chief intervention',
  SUMMONS_REQUEST: 'Summons request',
};

/** Allowed case status transitions. */
const TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  SUBMITTED: ['UNDER_REVIEW', 'ACCEPTED', 'REJECTED'],
  UNDER_REVIEW: ['ACCEPTED', 'REJECTED'],
  ACCEPTED: ['HEARING_SCHEDULED', 'IN_MEDIATION', 'RESOLVED', 'CLOSED'],
  HEARING_SCHEDULED: ['IN_MEDIATION', 'RESOLVED', 'CLOSED', 'ACCEPTED'],
  IN_MEDIATION: ['HEARING_SCHEDULED', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED', 'IN_MEDIATION'],
  REJECTED: ['UNDER_REVIEW', 'CLOSED'],
  CLOSED: ['UNDER_REVIEW'],
};
/** Decisions reserved for the chief (approve / reject a request, close a case). */
const CHIEF_ONLY: CaseStatus[] = ['ACCEPTED', 'REJECTED', 'CLOSED'];

export async function loadCase(a: Actor, id: string) {
  const c = await prisma.case.findFirst({ where: { AND: [{ id }, caseScope(a)] }, include: { palace: true } });
  if (!c) throw notFound('Case');
  return c;
}

export const statusLabel = (s: string) => s.replace(/_/g, ' ').toLowerCase();

// ─────────────── List / search ───────────────

router.get('/', async (req, res) => {
  const a = actor(req);
  const { skip, take, page, pageSize } = pageArgs(req.query);
  const q = parse(
    z.object({
      search: optStr,
      status: z.enum(CaseStatusEnum).optional(),
      type: z.enum(CaseType).optional(),
      priority: z.enum(CasePriority).optional(),
      assignedToId: optStr,
      palaceId: optStr,
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      mine: z.enum(['assigned']).optional(),
    }),
    req.query,
  );
  const where: Prisma.CaseWhereInput = {
    AND: [
      caseScope(a),
      q.status ? { status: q.status } : {},
      q.type ? { type: q.type } : {},
      q.priority ? { priority: q.priority } : {},
      q.assignedToId ? { assignedToId: q.assignedToId === 'none' ? null : q.assignedToId } : {},
      q.mine === 'assigned' ? { assignedToId: a.id } : {},
      q.palaceId && a.role === 'SUPER_ADMIN' ? { palaceId: q.palaceId } : {},
      q.from || q.to ? { createdAt: { gte: q.from, lte: q.to } } : {},
      q.search
        ? {
            OR: ['reference', 'title', 'complainantName', 'respondentName', 'description'].map((f) => ({
              [f]: { contains: q.search, mode: 'insensitive' as const },
            })),
          }
        : {},
    ],
  };
  const [items, total] = await Promise.all([
    prisma.case.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
      include: { palace: { select: { id: true, name: true, code: true } }, assignedTo: { select: userSummarySelect } },
    }),
    prisma.case.count({ where }),
  ]);
  res.json(paged(items, total, page, pageSize));
});

// ─────────────── Create (community submission or staff registration) ───────────────

const createSchema = z.object({
  palaceId: z.string().uuid(),
  type: z.enum(CaseType),
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().min(20).max(5000),
  priority: z.enum(CasePriority).optional(),
  location: optionalText(200),
  incidentDate: z.coerce.date().optional().nullable(),
  isConfidential: z.boolean().optional(),
  respondentName: optionalText(120),
  respondentPhone: phoneSchema.optional().nullable().or(z.literal('').transform(() => null)),
  respondentEmail: z.email().optional().nullable().or(z.literal('').transform(() => null)),
  respondentAddress: optionalText(200),
  // walk-in registration by staff:
  complainantName: z.string().trim().min(2).max(120).optional(),
  complainantPhone: phoneSchema.optional().nullable().or(z.literal('').transform(() => null)),
  complainantEmail: z.email().optional().nullable().or(z.literal('').transform(() => null)),
});

router.post('/', async (req, res) => {
  const a = actor(req);
  const body = parse(createSchema, req.body);
  const palace = await prisma.palace.findUnique({ where: { id: body.palaceId } });
  if (!palace || !palace.isActive) throw badRequest('Selected palace is not available');

  const isCommunity = a.role === 'COMMUNITY_MEMBER';
  if (!isCommunity) {
    if (!can(a, 'CASE_REGISTER')) throw forbidden();
    assertPalace(a, palace.id);
    if (!body.complainantName) throw badRequest('Complainant name is required when registering a case');
  }

  let complainantId: string | null = null;
  let complainantName: string, complainantPhone: string | null, complainantEmail: string | null;
  if (isCommunity) {
    const me = await prisma.user.findUniqueOrThrow({ where: { id: a.id } });
    complainantId = me.id;
    complainantName = `${me.firstName} ${me.lastName}`;
    complainantPhone = me.phone;
    complainantEmail = me.email;
  } else {
    complainantName = body.complainantName!;
    complainantPhone = body.complainantPhone ?? null;
    complainantEmail = body.complainantEmail ?? null;
    if (complainantEmail) {
      const linked = await prisma.user.findUnique({ where: { email: complainantEmail.toLowerCase() } });
      if (linked?.role === 'COMMUNITY_MEMBER') complainantId = linked.id;
    }
  }

  const reference = await generateReference('CSM', palace.code);
  const c = await prisma.case.create({
    data: {
      reference,
      palaceId: palace.id,
      type: body.type,
      title: body.title,
      description: body.description,
      priority: isCommunity ? 'NORMAL' : (body.priority ?? 'NORMAL'),
      location: body.location,
      incidentDate: body.incidentDate ?? null,
      isConfidential: body.isConfidential ?? false,
      respondentName: body.respondentName,
      respondentPhone: body.respondentPhone ?? null,
      respondentEmail: body.respondentEmail ?? null,
      respondentAddress: body.respondentAddress,
      complainantId,
      complainantName,
      complainantPhone,
      complainantEmail,
      createdById: a.id,
      status: isCommunity ? 'SUBMITTED' : 'UNDER_REVIEW',
    },
  });

  await recordActivity({
    caseId: c.id,
    actorId: a.id,
    action: 'CASE_CREATED',
    description: isCommunity ? `${TYPE_LABEL[c.type]} submitted online` : `${TYPE_LABEL[c.type]} registered at the palace by ${a.firstName} ${a.lastName}`,
  });
  await audit(req, { action: 'CASE_CREATED', entityType: 'Case', entityId: c.id, palaceId: c.palaceId, metadata: { reference, type: c.type } });

  const ack = {
    title: `Case ${reference} received`,
    body: `Your ${TYPE_LABEL[c.type].toLowerCase()} "${c.title}" has been received by ${palace.name}. Use reference ${reference} to track its progress.`,
    link: `/app/cases/${c.id}`,
  };
  if (complainantId) void notify({ userId: complainantId, ...ack });
  else if (complainantPhone || complainantEmail) void notify({ phone: complainantPhone, email: complainantEmail, ...ack, link: `/track?ref=${reference}` });
  void notifyPalaceOfficials(
    palace.id,
    { title: `New ${TYPE_LABEL[c.type].toLowerCase()}: ${reference}`, body: c.title, link: `/app/cases/${c.id}` },
    { includeStaffWith: 'CASE_MANAGE' },
  );
  res.status(201).json(c);
});

// ─────────────── Detail ───────────────

router.get('/:id', async (req, res) => {
  const a = actor(req);
  const c = await loadCase(a, param(req, 'id'));
  const official = isAdminOrOfficial(a);
  const [statements, documents, hearings, summons, activity, assignedTo, createdBy] = await Promise.all([
    official
      ? prisma.statement.findMany({ where: { caseId: c.id }, orderBy: { createdAt: 'asc' }, include: { recordedBy: { select: userSummarySelect } } })
      : Promise.resolve([]),
    prisma.document.findMany({
      where: { caseId: c.id, ...(official ? {} : { OR: [{ uploadedById: a.id }, { category: 'OFFICIAL' }] }) },
      orderBy: { createdAt: 'desc' },
      include: { uploadedBy: { select: userSummarySelect } },
    }),
    prisma.hearing.findMany({ where: { caseId: c.id }, orderBy: { scheduledAt: 'desc' } }),
    prisma.summons.findMany({
      where: { caseId: c.id, ...(official ? {} : { status: { not: 'PENDING' } }) },
      orderBy: { createdAt: 'desc' },
      select: { id: true, reference: true, recipientName: true, status: true, hearingDate: true, location: true, createdAt: true },
    }),
    prisma.activityEvent.findMany({
      where: { caseId: c.id, ...(official ? {} : { isInternal: false }) },
      orderBy: { createdAt: 'desc' },
      include: { actor: { select: userSummarySelect } },
    }),
    c.assignedToId ? prisma.user.findUnique({ where: { id: c.assignedToId }, select: userSummarySelect }) : null,
    prisma.user.findUnique({ where: { id: c.createdById }, select: userSummarySelect }),
  ]);

  res.json({
    ...c,
    assignedTo,
    createdBy,
    statements: statements.map(({ contentEnc, ...s }) => ({ ...s, content: decrypt(contentEnc) })),
    documents,
    hearings: hearings.map(({ outcomeNotesEnc, ...h }) => ({ ...h, outcomeNotes: official ? decrypt(outcomeNotesEnc) : null })),
    summons,
    activity,
    allowedTransitions: official ? TRANSITIONS[c.status].filter((s) => !CHIEF_ONLY.includes(s) || a.role !== 'PALACE_STAFF') : [],
  });
});

// ─────────────── Update details ───────────────

router.patch('/:id', requirePermission('CASE_MANAGE'), async (req, res) => {
  const a = actor(req);
  const c = await loadCase(a, param(req, 'id'));
  const body = parse(
    createSchema
      .pick({ title: true, description: true, priority: true, location: true, incidentDate: true, isConfidential: true, respondentName: true, respondentPhone: true, respondentEmail: true, respondentAddress: true })
      .partial(),
    req.body,
  );
  const updated = await prisma.case.update({ where: { id: c.id }, data: body });
  await recordActivity({ caseId: c.id, actorId: a.id, action: 'CASE_UPDATED', description: `Case details updated (${Object.keys(body).join(', ')})`, isInternal: true });
  await audit(req, { action: 'CASE_UPDATED', entityType: 'Case', entityId: c.id, palaceId: c.palaceId, metadata: { fields: Object.keys(body) } });
  res.json(updated);
});

// ─────────────── Assign ───────────────

router.post('/:id/assign', requirePermission('CASE_ASSIGN'), async (req, res) => {
  const a = actor(req);
  const c = await loadCase(a, param(req, 'id'));
  const { assignedToId } = parse(z.object({ assignedToId: z.string().uuid().nullable() }), req.body);
  let assignee = null;
  if (assignedToId) {
    assignee = await prisma.user.findUnique({ where: { id: assignedToId } });
    if (!assignee || !assignee.isActive || assignee.palaceId !== c.palaceId || !['CHIEF', 'PALACE_STAFF'].includes(assignee.role)) {
      throw badRequest('Cases can only be assigned to active officials of the same palace');
    }
  }
  await prisma.case.update({ where: { id: c.id }, data: { assignedToId } });
  await recordActivity({
    caseId: c.id,
    actorId: a.id,
    action: 'CASE_ASSIGNED',
    description: assignee ? `Assigned to ${assignee.firstName} ${assignee.lastName}${assignee.staffTitle ? ` (${assignee.staffTitle})` : ''}` : 'Assignment removed',
    isInternal: true,
  });
  await audit(req, { action: 'CASE_ASSIGNED', entityType: 'Case', entityId: c.id, palaceId: c.palaceId, metadata: { assignedToId } });
  if (assignee && assignee.id !== a.id) {
    void notify({ userId: assignee.id, title: `Case ${c.reference} assigned to you`, body: c.title, link: `/app/cases/${c.id}`, channels: ['IN_APP', 'EMAIL'] });
  }
  res.json({ ok: true });
});

/** Officials of the case's palace who can be assigned the case. */
router.get('/:id/assignees', requirePermission('CASE_ASSIGN'), async (req, res) => {
  const c = await loadCase(actor(req), param(req, 'id'));
  const users = await prisma.user.findMany({
    where: { palaceId: c.palaceId, isActive: true, role: { in: ['CHIEF', 'PALACE_STAFF'] } },
    select: { ...userSummarySelect, _count: { select: { casesAssigned: { where: { status: { notIn: ['RESOLVED', 'CLOSED', 'REJECTED'] } } } } } },
    orderBy: [{ role: 'asc' }, { firstName: 'asc' }],
  });
  res.json(users.map(({ _count, ...u }) => ({ ...u, openCases: _count.casesAssigned })));
});

// ─────────────── Status workflow ───────────────

router.post('/:id/status', requirePermission('CASE_MANAGE'), async (req, res) => {
  const a = actor(req);
  const c = await loadCase(a, param(req, 'id'));
  const { status, note } = parse(z.object({ status: z.enum(CaseStatusEnum), note: optionalText(2000) }), req.body);
  if (!TRANSITIONS[c.status].includes(status)) throw badRequest(`Cannot move a case from ${statusLabel(c.status)} to ${statusLabel(status)}`);
  if (CHIEF_ONLY.includes(status) && a.role === 'PALACE_STAFF') throw forbidden('Only the chief can approve, reject or close a case');

  await prisma.case.update({
    where: { id: c.id },
    data: {
      status,
      ...(note ? { decisionNote: note } : {}),
      ...(status === 'RESOLVED' ? { resolvedAt: new Date() } : {}),
    },
  });
  await recordActivity({ caseId: c.id, actorId: a.id, action: 'STATUS_CHANGED', description: `Status changed to ${statusLabel(status)}${note ? `: ${note}` : ''}` });
  await audit(req, { action: 'CASE_STATUS_CHANGED', entityType: 'Case', entityId: c.id, palaceId: c.palaceId, metadata: { from: c.status, to: status } });
  const msg = { title: `Case ${c.reference} updated`, body: `Your case "${c.title}" is now ${statusLabel(status)}.${note ? `\n\n${note}` : ''}` };
  if (c.complainantId) void notify({ userId: c.complainantId, ...msg, link: `/app/cases/${c.id}` });
  else void notify({ phone: c.complainantPhone, email: c.complainantEmail, ...msg, link: `/track?ref=${c.reference}` });
  res.json({ ok: true });
});

// ─────────────── Official response from the palace ───────────────

router.post('/:id/respond', async (req, res) => {
  const a = actor(req);
  if (!isAdminOrOfficial(a)) throw forbidden();
  const c = await loadCase(a, param(req, 'id'));
  const { message } = parse(z.object({ message: z.string().trim().min(2).max(3000) }), req.body);
  const sender = `${a.firstName} ${a.lastName}${a.staffTitle ? `, ${a.staffTitle}` : ''}`;
  await recordActivity({ caseId: c.id, actorId: a.id, action: 'OFFICIAL_RESPONSE', description: `Official response from ${sender}: ${message}` });
  await audit(req, { action: 'CASE_RESPONSE_SENT', entityType: 'Case', entityId: c.id, palaceId: c.palaceId });
  const msg = { title: `Official response on case ${c.reference}`, body: `${message}\n\n(${sender}, ${c.palace.name})` };
  if (c.complainantId) void notify({ userId: c.complainantId, ...msg, link: `/app/cases/${c.id}` });
  else void notify({ phone: c.complainantPhone, email: c.complainantEmail, ...msg });
  res.json({ ok: true });
});

// ─────────────── Statements (encrypted) ───────────────

router.post('/:id/statements', requirePermission('CASE_MANAGE'), async (req, res) => {
  const a = actor(req);
  const c = await loadCase(a, param(req, 'id'));
  const body = parse(
    z.object({ partyName: z.string().trim().min(2).max(120), partyRole: z.enum(PartyRole), content: z.string().trim().min(5).max(20000) }),
    req.body,
  );
  const st = await prisma.statement.create({
    data: { caseId: c.id, partyName: body.partyName, partyRole: body.partyRole, contentEnc: encrypt(body.content), recordedById: a.id },
  });
  await recordActivity({ caseId: c.id, actorId: a.id, action: 'STATEMENT_RECORDED', description: `Statement recorded from ${body.partyName} (${body.partyRole.toLowerCase()})`, isInternal: true });
  await audit(req, { action: 'STATEMENT_RECORDED', entityType: 'Statement', entityId: st.id, palaceId: c.palaceId });
  res.status(201).json({ ...st, contentEnc: undefined, content: body.content });
});

export default router;
