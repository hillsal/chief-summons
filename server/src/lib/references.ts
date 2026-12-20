import { prisma } from './prisma.js';

/** Atomically increments a named counter and returns the new value. Safe under concurrency. */
export async function nextSequence(key: string): Promise<number> {
  const rows = await prisma.$queryRaw<{ value: number }[]>`
    INSERT INTO "Sequence" ("key", "value") VALUES (${key}, 1)
    ON CONFLICT ("key") DO UPDATE SET "value" = "Sequence"."value" + 1
    RETURNING "value"`;
  return Number(rows[0].value);
}

type Kind = 'CSM' | 'SUM' | 'REC';

/** e.g. CSM-MANHYIA-2026-000123 */
export async function generateReference(kind: Kind, palaceCode: string): Promise<string> {
  const year = new Date().getFullYear();
  const n = await nextSequence(`${kind}-${palaceCode}-${year}`);
  return `${kind}-${palaceCode}-${year}-${String(n).padStart(6, '0')}`;
}
