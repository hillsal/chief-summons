import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { optStr, param, parse } from '../lib/http.js';
import { badRequest } from '../lib/errors.js';
import { actor, type Actor } from '../middleware/auth.js';
import { caseScope, summonsScope, recommendationScope, palaceFilter } from '../services/access.js';
import { audit } from '../services/audit.js';
import { tablePdf } from '../services/documents/pdf.js';
import { tableXlsx } from '../services/documents/excel.js';

const router = Router();

const d = (v: Date | null | undefined) => (v ? v.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const label = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : '');
const name = (u: { firstName: string; lastName: string } | null | undefined) => (u ? `${u.firstName} ${u.lastName}` : '');

type Col = { header: string; key: string; width: number };
type Report = { title: string; columns: Col[]; rows: (a: Actor, f: Filters) => Promise<Record<string, unknown>[]> };
type Filters = { from?: Date; to?: Date; status?: string; palaceId?: string };

const range = (f: Filters) => (f.from || f.to ? { gte: f.from, lte: f.to } : undefined);
const palaceOf = (a: Actor, f: Filters) => (a.role === 'SUPER_ADMIN' && f.palaceId ? { palaceId: f.palaceId } : {});

const REPORTS: Record<string, Report> = {
  cases: {
    title: 'Cases Report',
    columns: [
      { header: 'Reference', key: 'reference', width: 34 }, { header: 'Palace', key: 'palace', width: 20 }, { header: 'Type', key: 'type', width: 18 },
      { header: 'Title', key: 'title', width: 36 }, { header: 'Complainant', key: 'complainant', width: 20 }, { header: 'Respondent', key: 'respondent', width: 20 },
      { header: 'Status', key: 'status', width: 16 }, { header: 'Priority', key: 'priority', width: 13 }, { header: 'Assigned to', key: 'assignedTo', width: 20 },
      { header: 'Submitted', key: 'createdAt', width: 20 },
    ],
    rows: async (a, f) => {
      const items = await prisma.case.findMany({
        where: { AND: [caseScope(a), palaceOf(a, f), f.status ? { status: f.status as never } : {}, { createdAt: range(f) }] },
        include: { palace: true, assignedTo: true },
        orderBy: { createdAt: 'desc' },
        take: 5000,
      });
      return items.map((c) => ({
        reference: c.reference, palace: c.palace.name, type: label(c.type), title: c.title, complainant: c.complainantName, respondent: c.respondentName ?? '',
        status: label(c.status), priority: label(c.priority), assignedTo: name(c.assignedTo), createdAt: d(c.createdAt),
      }));
    },
  },
  summons: {
    title: 'Summons Report',
    columns: [
      { header: 'Reference', key: 'reference', width: 34 }, { header: 'Palace', key: 'palace', width: 20 }, { header: 'Recipient', key: 'recipient', width: 22 },
      { header: 'Reason', key: 'reason', width: 40 }, { header: 'Hearing date', key: 'hearingDate', width: 20 }, { header: 'Location', key: 'location', width: 20 },
      { header: 'Status', key: 'status', width: 14 }, { header: 'Prepared by', key: 'preparedBy', width: 20 }, { header: 'Issued by', key: 'issuedBy', width: 20 },
      { header: 'Issued', key: 'issuedAt', width: 20 },
    ],
    rows: async (a, f) => {
      const items = await prisma.summons.findMany({
        where: { AND: [summonsScope(a), palaceOf(a, f), f.status ? { status: f.status as never } : {}, { createdAt: range(f) }] },
        include: { palace: true, preparedBy: true, issuedBy: true },
        orderBy: { createdAt: 'desc' },
        take: 5000,
      });
      return items.map((s) => ({
        reference: s.reference, palace: s.palace.name, recipient: s.recipientName, reason: s.reason, hearingDate: d(s.hearingDate), location: s.location,
        status: label(s.status), preparedBy: name(s.preparedBy), issuedBy: name(s.issuedBy), issuedAt: d(s.issuedAt),
      }));
    },
  },
  hearings: {
    title: 'Hearings Report',
    columns: [
      { header: 'Case', key: 'case', width: 26 }, { header: 'Title', key: 'title', width: 36 }, { header: 'Date', key: 'date', width: 22 },
      { header: 'Location', key: 'location', width: 22 }, { header: 'Status', key: 'status', width: 14 }, { header: 'Outcome', key: 'outcome', width: 40 },
    ],
    rows: async (a, f) => {
      const items = await prisma.hearing.findMany({
        where: { case: { AND: [caseScope(a), palaceOf(a, f)] }, ...(f.status ? { status: f.status as never } : {}), scheduledAt: range(f) },
        include: { case: true },
        orderBy: { scheduledAt: 'desc' },
        take: 5000,
      });
      return items.map((h) => ({ case: h.case.reference, title: h.case.title, date: d(h.scheduledAt), location: h.location, status: label(h.status), outcome: h.outcome ?? '' }));
    },
  },
  recommendations: {
    title: 'Recommendations Report',
    columns: [
      { header: 'Reference', key: 'reference', width: 26 }, { header: 'Category', key: 'category', width: 22 }, { header: 'Title', key: 'title', width: 36 },
      { header: 'Submitted by', key: 'submittedBy', width: 20 }, { header: 'Status', key: 'status', width: 14 }, { header: 'Response', key: 'response', width: 40 },
      { header: 'Submitted', key: 'createdAt', width: 20 },
    ],
    rows: async (a, f) => {
      const items = await prisma.recommendation.findMany({
        where: { AND: [recommendationScope(a), palaceOf(a, f), f.status ? { status: f.status as never } : {}, { createdAt: range(f) }] },
        include: { submittedBy: true },
        orderBy: { createdAt: 'desc' },
        take: 5000,
      });
      return items.map((r) => ({ reference: r.reference, category: label(r.category), title: r.title, submittedBy: name(r.submittedBy), status: label(r.status), response: r.response ?? '', createdAt: d(r.createdAt) }));
    },
  },
  staff: {
    title: 'Staff Activity Report',
    columns: [
      { header: 'Name', key: 'name', width: 22 }, { header: 'Title', key: 'title', width: 22 }, { header: 'Role', key: 'role', width: 14 },
      { header: 'Palace', key: 'palace', width: 20 }, { header: 'Status', key: 'status', width: 10 }, { header: 'Cases assigned', key: 'cases', width: 14 },
      { header: 'Summons prepared', key: 'prepared', width: 16 }, { header: 'Summons issued', key: 'issued', width: 14 }, { header: 'Actions logged', key: 'actions', width: 14 },
      { header: 'Last login', key: 'lastLogin', width: 20 },
    ],
    rows: async (a, f) => {
      const items = await prisma.user.findMany({
        where: { role: { in: ['CHIEF', 'PALACE_STAFF'] }, ...palaceFilter(a), ...palaceOf(a, f) },
        include: { palace: true, _count: { select: { casesAssigned: true, summonsPrepared: true, summonsIssued: true, auditLogs: true } } },
        orderBy: { firstName: 'asc' },
      });
      return items.map((u) => ({
        name: name(u), title: u.staffTitle ?? '', role: label(u.role), palace: u.palace?.name ?? '', status: u.isActive ? 'Active' : 'Inactive',
        cases: u._count.casesAssigned, prepared: u._count.summonsPrepared, issued: u._count.summonsIssued, actions: u._count.auditLogs, lastLogin: d(u.lastLoginAt),
      }));
    },
  },
};

router.get('/', (_req, res) => {
  res.json(Object.entries(REPORTS).map(([key, r]) => ({ key, title: r.title })));
});

router.get('/:type', async (req, res) => {
  const a = actor(req);
  const report = REPORTS[param(req, 'type')];
  if (!report) throw badRequest('Unknown report type');
  const q = parse(
    z.object({ format: z.enum(['pdf', 'xlsx', 'json']).default('json'), from: z.coerce.date().optional(), to: z.coerce.date().optional(), status: optStr, palaceId: optStr }),
    req.query,
  );
  const rows = await report.rows(a, q);
  await audit(req, { action: 'REPORT_GENERATED', entityType: 'Report', entityId: param(req, 'type'), metadata: { format: q.format, rows: rows.length } });
  const scopeName = a.role === 'SUPER_ADMIN' ? 'All palaces' : ((await prisma.palace.findUnique({ where: { id: a.palaceId! } }))?.name ?? '');
  const subtitle = `${scopeName} · ${q.from ? d(q.from) : 'All time'} – ${q.to ? d(q.to) : 'present'} · Generated ${d(new Date())} by ${name(a)}`;
  const filename = `${param(req, 'type')}-report-${new Date().toISOString().slice(0, 10)}`;
  if (q.format === 'pdf') {
    const buf = await tablePdf({ title: report.title, subtitle, columns: report.columns, rows });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.pdf"`);
    return res.send(buf);
  }
  if (q.format === 'xlsx') {
    const buf = await tableXlsx({ title: report.title, columns: report.columns, rows });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.xlsx"`);
    return res.send(buf);
  }
  res.json({ title: report.title, subtitle, columns: report.columns, rows });
});

export default router;
