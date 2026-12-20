import type { Palace, User } from '@prisma/client';
import { decrypt, maskNationalId } from '../lib/crypto.js';

/** Strips secrets before a user record leaves the API. */
export function publicUser(u: User & { palace?: Palace | null }) {
  const { passwordHash: _p, nationalIdEnc, ...rest } = u;
  let nationalIdMasked: string | null = null;
  try {
    nationalIdMasked = maskNationalId(decrypt(nationalIdEnc));
  } catch {
    nationalIdMasked = null;
  }
  return { ...rest, nationalIdMasked, fullName: `${u.firstName} ${u.lastName}` };
}

export const userSummarySelect = { id: true, firstName: true, lastName: true, email: true, role: true, staffTitle: true } as const;

export const passwordRules = {
  min: 8,
  test: (p: string) => /[A-Za-z]/.test(p) && /[0-9]/.test(p),
  message: 'Password must be at least 8 characters and include a letter and a number',
};
