import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import type { Permission, Role } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { randomToken, sha256, encrypt } from '../lib/crypto.js';
import { badRequest } from '../lib/errors.js';
import { primaryClientUrl, isProd } from '../config/env.js';
import { notify } from './notifications/index.js';
import { audit } from './audit.js';
import { DEFAULT_STAFF_PERMISSIONS } from './access.js';

export interface NewAccount {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  role: Role;
  palaceId?: string | null;
  staffTitle?: string | null;
  permissions?: Permission[];
  password?: string | null;
  nationalId?: string | null;
}

/**
 * Creates a chief / staff / admin account. If no password is supplied, the user
 * receives a one-time invitation link (valid 72h) to set their own password.
 */
export async function createAccount(req: Request, input: NewAccount) {
  if ((input.role === 'CHIEF' || input.role === 'PALACE_STAFF') && !input.palaceId) {
    throw badRequest('Chiefs and palace staff must belong to a palace');
  }
  if (await prisma.user.findUnique({ where: { email: input.email } })) throw badRequest('An account with this email already exists');

  const user = await prisma.user.create({
    data: {
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: input.phone ?? null,
      role: input.role,
      palaceId: input.role === 'SUPER_ADMIN' || input.role === 'COMMUNITY_MEMBER' ? null : input.palaceId,
      staffTitle: input.staffTitle ?? (input.role === 'CHIEF' ? 'Chief' : null),
      permissions: input.role === 'PALACE_STAFF' ? (input.permissions ?? DEFAULT_STAFF_PERMISSIONS) : [],
      passwordHash: await bcrypt.hash(input.password || randomToken(24), 12),
      nationalIdEnc: input.nationalId ? encrypt(input.nationalId) : null,
    },
  });

  let inviteLink: string | null = null;
  if (!input.password) {
    const token = randomToken(32);
    await prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 72 * 3600_000) } });
    inviteLink = `${primaryClientUrl}/reset-password?token=${token}&invite=1`;
    if (!isProd) console.log(`[dev] invitation link for ${user.email}: ${inviteLink}`);
  }
  void notify({
    userId: user.id,
    title: 'Your palace account has been created',
    body: inviteLink
      ? `An account has been created for you as ${input.staffTitle ?? input.role.replace('_', ' ').toLowerCase()}. Set your password using this link (valid for 72 hours):\n\n${inviteLink}`
      : 'An account has been created for you. Sign in with the credentials provided by your administrator and change your password.',
    channels: ['IN_APP', 'EMAIL'],
  });
  await audit(req, { action: 'ACCOUNT_CREATED', entityType: 'User', entityId: user.id, palaceId: user.palaceId, metadata: { role: user.role, email: user.email } });
  return { user, inviteLink: isProd ? null : inviteLink };
}
