import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { parse } from '../lib/http.js';
import { audit } from '../services/audit.js';

export const DEFAULT_SETTINGS = {
  platformName: 'Chief Summons Management System',
  supportEmail: 'support@example.com',
  supportPhone: '+233 30 000 0000',
  allowRegistration: true,
  maintenanceMessage: '',
  defaultHearingLocation: 'Palace Courtyard',
};
export type Settings = typeof DEFAULT_SETTINGS;

export async function getSettings(): Promise<Settings> {
  const rows = await prisma.systemSetting.findMany();
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) } as Settings;
}

const router = Router();

router.get('/', async (_req, res) => {
  res.json(await getSettings());
});

router.put('/', async (req, res) => {
  const body = parse(
    z.object({
      platformName: z.string().trim().min(3).max(100),
      supportEmail: z.email(),
      supportPhone: z.string().trim().max(30),
      allowRegistration: z.boolean(),
      maintenanceMessage: z.string().trim().max(300),
      defaultHearingLocation: z.string().trim().max(200),
    }).partial(),
    req.body,
  );
  await prisma.$transaction(
    Object.entries(body).map(([key, value]) =>
      prisma.systemSetting.upsert({ where: { key }, create: { key, value: value as never }, update: { value: value as never } }),
    ),
  );
  await audit(req, { action: 'SETTINGS_UPDATED', entityType: 'SystemSetting', metadata: body });
  res.json(await getSettings());
});

export default router;
