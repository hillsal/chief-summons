import type { Request, Response, NextFunction } from 'express';
import type { Permission, Role } from '@prisma/client';
import { verifyAccessToken } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';
import { forbidden, unauthorized } from '../lib/errors.js';
import { can } from '../services/access.js';

export interface Actor {
  id: string;
  role: Role;
  palaceId: string | null;
  permissions: Permission[];
  firstName: string;
  lastName: string;
  email: string;
  staffTitle: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: Actor;
    }
  }
}

/**
 * Verifies the bearer token, then re-loads the user from the database so that
 * deactivation and permission changes take effect immediately (not at token expiry).
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(unauthorized());
  let sub: string;
  try {
    sub = verifyAccessToken(header.slice(7)).sub;
  } catch {
    return next(unauthorized('Session expired, please sign in again'));
  }
  const user = await prisma.user.findUnique({
    where: { id: sub },
    select: { id: true, role: true, palaceId: true, permissions: true, isActive: true, firstName: true, lastName: true, email: true, staffTitle: true },
  });
  if (!user || !user.isActive) return next(unauthorized('Account is inactive'));
  const { isActive: _ignored, ...actor } = user;
  req.user = actor;
  next();
}

export const actor = (req: Request): Actor => {
  if (!req.user) throw unauthorized();
  return req.user;
};

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };

/** Passes if the actor holds ANY of the permissions (chiefs & super admins implicitly hold all). */
export const requirePermission =
  (...perms: Permission[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!perms.some((p) => can(req.user!, p))) return next(forbidden());
    next();
  };
