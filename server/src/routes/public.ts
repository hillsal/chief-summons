import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma.js';
import { optionalText, parse, phoneSchema } from '../lib/http.js';
import { badRequest, notFound } from '../lib/errors.js';
import { isProd } from '../config/env.js';
import { normalizePhone } from '../services/notifications/providers.js';
import { notifyPalaceOfficials } from '../services/notifications/index.js';
import { getSettings } from './settings.js';

/** Unauthenticated endpoints: palace directory, case tracking, summons verification, contact. */
const router = Router();
const limiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: isProd ? 30 : 500, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many requests, please slow down.' } });

router.get('/palaces', async (_req, res) => {
  res.json(
    await prisma.palace.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, code: true, traditionalArea: true, region: true, address: true, phone: true, email: true, description: true },
    }),
  );
});

router.get('/settings', async (_req, res) => {
  const s = await getSettings();
  res.json({ platformName: s.platformName, supportEmail: s.supportEmail, supportPhone: s.supportPhone, allowRegistration: s.allowRegistration, maintenanceMessage: s.maintenanceMessage, defaultHearingLocation: s.defaultHearingLocation });
});

router.get('/stats', async (_req, res) => {
  const [palaces, resolved, summons] = await Promise.all([
    prisma.palace.count({ where: { isActive: true } }),
    prisma.case.count({ where: { status: { in: ['RESOLVED', 'CLOSED'] } } }),
    prisma.summons.count({ where: { status: { not: 'PENDING' } } }),
  ]);
  res.json({ palaces, resolved, summons });
});

const samePhone = (a?: string | null, b?: string | null) => Boolean(a && b && normalizePhone(a) === normalizePhone(b));

/** Track a case with its reference + the complainant's phone or email (no account needed). */
router.get('/cases/track', limiter, async (req, res) => {
  const q = parse(z.object({ ref: z.string().trim().min(5).max(60), contact: z.string().trim().min(5).max(120) }), req.query);
  const c = await prisma.case.findUnique({
    where: { reference: q.ref.toUpperCase() },
    include: {
      palace: { select: { name: true, phone: true } },
      hearings: { where: { status: { in: ['SCHEDULED', 'RESCHEDULED'] }, scheduledAt: { gte: new Date() } }, orderBy: { scheduledAt: 'asc' }, take: 1 },
      activity: { where: { isInternal: false }, orderBy: { createdAt: 'desc' }, take: 15, select: { description: true, createdAt: true, action: true } },
      complainant: { select: { email: true, phone: true } },
    },
  });
  const contact = q.contact.toLowerCase();
  const emails = [c?.complainantEmail, c?.complainant?.email].filter(Boolean).map((e) => e!.toLowerCase());
  const phones = [c?.complainantPhone, c?.complainant?.phone];
  const matches = c && (emails.includes(contact) || phones.some((p) => samePhone(p, q.contact)));
  // Identical error for "not found" and "wrong contact" so references can't be enumerated.
  if (!c || !matches) throw notFound('No case matches that reference and contact. Case');
  res.json({
    reference: c.reference,
    type: c.type,
    title: c.title,
    status: c.status,
    palace: c.palace,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    nextHearing: c.hearings[0] ? { scheduledAt: c.hearings[0].scheduledAt, location: c.hearings[0].location } : null,
    timeline: c.activity,
  });
});

/** Verify that a printed summons is genuine. */
router.get('/summons/verify', limiter, async (req, res) => {
  const q = parse(z.object({ ref: z.string().trim().min(5).max(60), code: z.string().trim().min(4).max(20) }), req.query);
  const s = await prisma.summons.findUnique({
    where: { reference: q.ref.toUpperCase() },
    include: { palace: { select: { name: true, traditionalArea: true, phone: true } }, issuedBy: { select: { firstName: true, lastName: true, staffTitle: true } } },
  });
  if (!s || s.status === 'PENDING' || s.verificationCode !== q.code.toUpperCase()) {
    return res.json({ valid: false, message: 'No issued summons matches this reference and verification code. It may be forged or mistyped.' });
  }
  const masked = s.recipientName.split(' ').map((p, i) => (i === 0 ? p : `${p[0]}.`)).join(' ');
  res.json({
    valid: true,
    reference: s.reference,
    palace: s.palace,
    recipientName: masked,
    hearingDate: s.hearingDate,
    location: s.location,
    status: s.status,
    issuedAt: s.issuedAt,
    issuedBy: s.issuedBy ? `${s.issuedBy.firstName} ${s.issuedBy.lastName}${s.issuedBy.staffTitle ? `, ${s.issuedBy.staffTitle}` : ''}` : null,
  });
});

router.post('/contact', limiter, async (req, res) => {
  const body = parse(
    z.object({
      palaceId: z.string().uuid().optional().nullable(),
      name: z.string().trim().min(2).max(120),
      email: z.email().optional().nullable().or(z.literal('').transform(() => null)),
      phone: phoneSchema.optional().nullable().or(z.literal('').transform(() => null)),
      subject: z.string().trim().min(3).max(160),
      message: z.string().trim().min(10).max(3000),
      website: optionalText(200), // honeypot: must stay empty
    }),
    req.body,
  );
  if (body.website) return res.status(201).json({ ok: true });
  if (!body.email && !body.phone) throw badRequest('Please provide an email or phone number so the palace can reply');
  const { website: _hp, ...data } = body;
  const msg = await prisma.contactMessage.create({ data });
  if (msg.palaceId) void notifyPalaceOfficials(msg.palaceId, { title: `New message: ${msg.subject}`, body: `From ${msg.name}`, link: '/app/messages', channels: ['IN_APP'] });
  res.status(201).json({ ok: true });
});

export default router;
