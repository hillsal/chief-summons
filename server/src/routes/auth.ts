import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma.js';
import { parse, phoneSchema } from '../lib/http.js';
import { badRequest, unauthorized } from '../lib/errors.js';
import { randomToken, sha256 } from '../lib/crypto.js';
import { signAccessToken } from '../lib/jwt.js';
import { env, isProd, primaryClientUrl } from '../config/env.js';
import { authenticate, actor } from '../middleware/auth.js';
import { audit } from '../services/audit.js';
import { notify } from '../services/notifications/index.js';
import { passwordRules, publicUser } from '../services/users.js';
import type { User } from '@prisma/client';
import { getSettings } from './settings.js';

const router = Router();
const COOKIE = 'csms_rt';

const strictLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: isProd ? 10 : 200, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many attempts. Please try again in 15 minutes.' } });

const password = z.string().min(passwordRules.min, passwordRules.message).max(128).refine(passwordRules.test, passwordRules.message);

async function issueSession(req: Request, res: Response, user: User) {
  const accessToken = signAccessToken({ sub: user.id, role: user.role, palaceId: user.palaceId, permissions: user.permissions });
  const refresh = randomToken();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 86400_000);
  await prisma.refreshToken.create({
    data: { userId: user.id, tokenHash: sha256(refresh), expiresAt, ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) },
  });
  res.cookie(COOKIE, refresh, { httpOnly: true, secure: isProd, sameSite: 'strict', path: '/api/auth', expires: expiresAt });
  const full = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, include: { palace: true } });
  return { accessToken, user: publicUser(full) };
}

router.post('/register', strictLimiter, async (req, res) => {
  const body = parse(
    z.object({
      firstName: z.string().trim().min(1).max(60),
      lastName: z.string().trim().min(1).max(60),
      email: z.email().trim().toLowerCase(),
      phone: phoneSchema,
      address: z.string().trim().max(200).optional(),
      password,
    }),
    req.body,
  );
  if (!(await getSettings()).allowRegistration) throw badRequest('Online registration is currently disabled. Please visit the palace.');
  const exists = await prisma.user.findUnique({ where: { email: body.email } });
  if (exists) throw badRequest('An account with this email already exists');
  const { password: plain, ...profile } = body;
  const user = await prisma.user.create({
    data: { ...profile, passwordHash: await bcrypt.hash(plain, 12), role: 'COMMUNITY_MEMBER' },
  });
  // Link any summons already issued to this person's contact details.
  await prisma.summons.updateMany({
    where: { recipientUserId: null, OR: [{ recipientEmail: { equals: body.email, mode: 'insensitive' } }, { recipientPhone: body.phone }] },
    data: { recipientUserId: user.id },
  });
  await audit(req, { actorId: user.id, action: 'USER_REGISTERED', entityType: 'User', entityId: user.id });
  void notify({ userId: user.id, title: 'Welcome to the Chief Summons Management System', body: 'Your account has been created. You can now submit complaints, track cases and receive official communications online.', link: '/app', channels: ['IN_APP', 'EMAIL'] });
  res.status(201).json(await issueSession(req, res, user));
});

router.post('/login', strictLimiter, async (req, res) => {
  const { email, password: pw } = parse(z.object({ email: z.email().trim().toLowerCase(), password: z.string().min(1) }), req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  // Constant-ish time: always run bcrypt even when the user does not exist.
  const ok = await bcrypt.compare(pw, user?.passwordHash ?? '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali');
  if (!user || !ok) {
    await audit(req, { actorId: user?.id ?? null, action: 'LOGIN_FAILED', entityType: 'User', entityId: user?.id, metadata: { email } });
    throw unauthorized('Invalid email or password');
  }
  if (!user.isActive) throw unauthorized('This account has been deactivated. Contact the palace administrator.');
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit(req, { actorId: user.id, action: 'LOGIN', entityType: 'User', entityId: user.id, palaceId: user.palaceId });
  res.json(await issueSession(req, res, user));
});

router.post('/refresh', async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (!token) return res.status(204).end(); // no session: not an error, just signed out
  const record = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  if (!record || record.expiresAt < new Date() || !record.user.isActive) {
    res.clearCookie(COOKIE, { path: '/api/auth' });
    throw unauthorized('Session expired');
  }
  if (record.revokedAt) {
    // Re-use of a rotated token suggests theft: revoke every session for this user.
    await prisma.refreshToken.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(req, { actorId: record.userId, action: 'REFRESH_TOKEN_REUSE', entityType: 'User', entityId: record.userId });
    res.clearCookie(COOKIE, { path: '/api/auth' });
    throw unauthorized('Session expired');
  }
  await prisma.refreshToken.update({ where: { id: record.id }, data: { revokedAt: new Date() } });
  res.json(await issueSession(req, res, record.user));
});

router.post('/logout', async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (token) await prisma.refreshToken.updateMany({ where: { tokenHash: sha256(token), revokedAt: null }, data: { revokedAt: new Date() } });
  res.clearCookie(COOKIE, { path: '/api/auth' });
  res.json({ ok: true });
});

router.post('/forgot-password', strictLimiter, async (req, res) => {
  const { email } = parse(z.object({ email: z.email().trim().toLowerCase() }), req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  if (user?.isActive) {
    const token = randomToken(32);
    await prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 30 * 60_000) } });
    void notify({
      email: user.email,
      title: 'Reset your password',
      body: `A password reset was requested for your account. This link expires in 30 minutes. If you did not request it, ignore this message.\n\n${primaryClientUrl}/reset-password?token=${token}`,
      channels: ['EMAIL'],
    });
    if (!isProd) console.log(`[dev] password reset link: ${primaryClientUrl}/reset-password?token=${token}`);
    await audit(req, { actorId: user.id, action: 'PASSWORD_RESET_REQUESTED', entityType: 'User', entityId: user.id });
  }
  // Same response either way to prevent account enumeration.
  res.json({ ok: true, message: 'If an account exists for that email, a reset link has been sent.' });
});

router.post('/reset-password', strictLimiter, async (req, res) => {
  const body = parse(z.object({ token: z.string().min(10), password }), req.body);
  const rec = await prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(body.token) } });
  if (!rec || rec.usedAt || rec.expiresAt < new Date()) throw badRequest('This reset link is invalid or has expired');
  await prisma.$transaction([
    prisma.user.update({ where: { id: rec.userId }, data: { passwordHash: await bcrypt.hash(body.password, 12) } }),
    prisma.passwordResetToken.update({ where: { id: rec.id }, data: { usedAt: new Date() } }),
    prisma.refreshToken.updateMany({ where: { userId: rec.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  await audit(req, { actorId: rec.userId, action: 'PASSWORD_RESET', entityType: 'User', entityId: rec.userId });
  res.json({ ok: true });
});

router.get('/me', authenticate, async (req, res) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: actor(req).id }, include: { palace: true } });
  res.json(publicUser(u));
});

router.post('/change-password', authenticate, async (req, res) => {
  const body = parse(z.object({ currentPassword: z.string().min(1), newPassword: password }), req.body);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: actor(req).id } });
  if (!(await bcrypt.compare(body.currentPassword, u.passwordHash))) throw badRequest('Current password is incorrect');
  await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(body.newPassword, 12) } });
  await audit(req, { action: 'PASSWORD_CHANGED', entityType: 'User', entityId: u.id });
  res.json({ ok: true });
});

export default router;
