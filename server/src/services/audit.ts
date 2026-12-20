import type { Request } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

interface AuditInput {
  action: string; // e.g. SUMMONS_ISSUED
  entityType: string; // e.g. Summons
  entityId?: string | null;
  palaceId?: string | null;
  metadata?: Prisma.InputJsonValue;
  actorId?: string | null;
}

/** Records an administrative action. Never throws into the request flow. */
export async function audit(req: Request | null, input: AuditInput) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? req?.user?.id ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        palaceId: input.palaceId ?? req?.user?.palaceId ?? null,
        ip: req?.ip ?? null,
        userAgent: req?.get('user-agent')?.slice(0, 300) ?? null,
        metadata: input.metadata,
      },
    });
  } catch (e) {
    console.error('Audit log write failed', e);
  }
}
