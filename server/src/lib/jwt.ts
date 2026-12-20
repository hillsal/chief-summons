import jwt from 'jsonwebtoken';
import type { Role, Permission } from '@prisma/client';
import { env } from '../config/env.js';

export interface AccessPayload {
  sub: string;
  role: Role;
  palaceId: string | null;
  permissions: Permission[];
}

export const signAccessToken = (p: AccessPayload) =>
  jwt.sign(p, env.JWT_ACCESS_SECRET, { expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'], issuer: 'csms' });

export const verifyAccessToken = (token: string) =>
  jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'csms' }) as AccessPayload & jwt.JwtPayload;
