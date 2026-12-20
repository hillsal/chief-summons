import { prisma } from '../lib/prisma.js';

export async function recordActivity(input: {
  caseId?: string | null;
  summonsId?: string | null;
  actorId?: string | null;
  action: string;
  description: string;
  isInternal?: boolean;
}) {
  await prisma.activityEvent.create({
    data: {
      caseId: input.caseId ?? null,
      summonsId: input.summonsId ?? null,
      actorId: input.actorId ?? null,
      action: input.action,
      description: input.description,
      isInternal: input.isInternal ?? false,
    },
  });
}
