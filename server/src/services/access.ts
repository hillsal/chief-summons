import type { Permission, Prisma, Role } from '@prisma/client';
import type { Actor } from '../middleware/auth.js';
import { forbidden } from '../lib/errors.js';

export const ALL_PERMISSIONS: Permission[] = [
  'CASE_REGISTER',
  'CASE_MANAGE',
  'CASE_ASSIGN',
  'SUMMONS_PREPARE',
  'SUMMONS_ISSUE',
  'HEARING_MANAGE',
  'RECOMMENDATION_RESPOND',
  'STAFF_MANAGE',
  'REPORTS_VIEW',
];

/** Default permissions granted to newly registered palace staff (SUMMONS_ISSUE must be delegated explicitly). */
export const DEFAULT_STAFF_PERMISSIONS: Permission[] = ['CASE_REGISTER', 'CASE_MANAGE', 'SUMMONS_PREPARE', 'HEARING_MANAGE'];

type Who = { role: Role; permissions: Permission[] };

export function can(actor: Who, perm: Permission): boolean {
  if (actor.role === 'SUPER_ADMIN' || actor.role === 'CHIEF') return true;
  if (actor.role === 'PALACE_STAFF') return actor.permissions.includes(perm);
  return false;
}

export const isPalaceOfficial = (a: { role: Role }) => a.role === 'CHIEF' || a.role === 'PALACE_STAFF';
export const isAdminOrOfficial = (a: { role: Role }) => a.role === 'SUPER_ADMIN' || isPalaceOfficial(a);

/** Throws unless the actor may act on records belonging to `palaceId`. */
export function assertPalace(actor: Actor, palaceId: string) {
  if (actor.role === 'SUPER_ADMIN') return;
  if (isPalaceOfficial(actor) && actor.palaceId === palaceId) return;
  throw forbidden('This record belongs to another palace');
}

/** Row-level visibility filter for cases. */
export function caseScope(actor: Actor): Prisma.CaseWhereInput {
  switch (actor.role) {
    case 'SUPER_ADMIN':
      return {};
    case 'CHIEF':
      return { palaceId: actor.palaceId ?? '__none__' };
    case 'PALACE_STAFF':
      return {
        palaceId: actor.palaceId ?? '__none__',
        OR: [{ isConfidential: false }, { assignedToId: actor.id }, { createdById: actor.id }],
      };
    default:
      return { complainantId: actor.id };
  }
}

/** Row-level visibility filter for summons. */
export function summonsScope(actor: Actor): Prisma.SummonsWhereInput {
  switch (actor.role) {
    case 'SUPER_ADMIN':
      return {};
    case 'CHIEF':
    case 'PALACE_STAFF':
      return { palaceId: actor.palaceId ?? '__none__' };
    default:
      // Community members see summons addressed to them, once officially issued.
      return { recipientUserId: actor.id, status: { not: 'PENDING' } };
  }
}

export function recommendationScope(actor: Actor): Prisma.RecommendationWhereInput {
  switch (actor.role) {
    case 'SUPER_ADMIN':
      return {};
    case 'CHIEF':
    case 'PALACE_STAFF':
      return { palaceId: actor.palaceId ?? '__none__' };
    default:
      return { submittedById: actor.id };
  }
}

/** Generic palace scope for chief/staff, empty for super admin. */
export function palaceFilter(actor: Actor): { palaceId?: string } {
  if (actor.role === 'SUPER_ADMIN') return {};
  return { palaceId: actor.palaceId ?? '__none__' };
}
