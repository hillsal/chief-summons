import type { NotificationChannel } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { primaryClientUrl } from '../../config/env.js';
import { sendEmail, sendSms, sendWhatsapp } from './providers.js';

export interface NotifyInput {
  /** Registered user to notify (in-app + their preferred channels). */
  userId?: string | null;
  /** Contact details for people who may not have an account (e.g. a summons recipient). */
  email?: string | null;
  phone?: string | null;
  title: string;
  body: string;
  /** App-relative link, e.g. /app/summons/123 */
  link?: string | null;
  /** Limit channels; default = all applicable. */
  channels?: NotificationChannel[];
}

const ALL: NotificationChannel[] = ['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP'];

async function deliver(id: string) {
  const n = await prisma.notification.findUnique({ where: { id } });
  if (!n || !n.recipient) return;
  const fullLink = n.link ? `${primaryClientUrl}${n.link}` : null;
  const shortText = `${n.title}: ${n.body}${fullLink ? ` ${fullLink}` : ''}`.slice(0, 600);
  try {
    if (n.channel === 'EMAIL') await sendEmail(n.recipient, n.title, n.body, fullLink);
    else if (n.channel === 'SMS') await sendSms(n.recipient, shortText);
    else if (n.channel === 'WHATSAPP') await sendWhatsapp(n.recipient, shortText);
    await prisma.notification.update({ where: { id }, data: { status: 'SENT', sentAt: new Date() } });
  } catch (e) {
    await prisma.notification.update({
      where: { id },
      data: { status: 'FAILED', error: String((e as Error).message).slice(0, 500) },
    });
  }
}

/**
 * Creates notification records for every applicable channel and dispatches
 * outbound messages in the background. Never throws into the caller.
 */
export async function notify(input: NotifyInput): Promise<void> {
  try {
    const wanted = new Set(input.channels ?? ALL);
    let email = input.email ?? null;
    let phone = input.phone ?? null;
    let prefs = { notifyEmail: true, notifySms: true, notifyWhatsapp: Boolean(input.phone) };

    if (input.userId) {
      const u = await prisma.user.findUnique({ where: { id: input.userId } });
      if (u) {
        email = email ?? u.email;
        phone = phone ?? u.phone;
        prefs = { notifyEmail: u.notifyEmail, notifySms: u.notifySms, notifyWhatsapp: u.notifyWhatsapp };
      }
    }

    const base = { userId: input.userId ?? null, title: input.title, body: input.body, link: input.link ?? null };
    const outbound: string[] = [];

    if (input.userId && wanted.has('IN_APP')) {
      await prisma.notification.create({ data: { ...base, channel: 'IN_APP', status: 'SENT', sentAt: new Date() } });
    }
    const queue = async (channel: NotificationChannel, recipient: string | null, enabled: boolean) => {
      if (!wanted.has(channel) || !recipient || !enabled) return;
      const n = await prisma.notification.create({ data: { ...base, channel, recipient } });
      outbound.push(n.id);
    };
    await queue('EMAIL', email, prefs.notifyEmail);
    await queue('SMS', phone, prefs.notifySms);
    await queue('WHATSAPP', phone, prefs.notifyWhatsapp);

    // Deliver asynchronously so slow providers never block the API response.
    setImmediate(() => {
      for (const id of outbound) void deliver(id);
    });
  } catch (e) {
    console.error('notify() failed', e);
  }
}

/** Notify every chief (and optionally staff with a permission) of a palace. */
export async function notifyPalaceOfficials(
  palaceId: string,
  msg: Omit<NotifyInput, 'userId' | 'email' | 'phone'>,
  opts: { includeStaffWith?: import('@prisma/client').Permission } = {},
) {
  const officials = await prisma.user.findMany({
    where: {
      palaceId,
      isActive: true,
      OR: [
        { role: 'CHIEF' },
        ...(opts.includeStaffWith ? [{ role: 'PALACE_STAFF' as const, permissions: { has: opts.includeStaffWith } }] : []),
      ],
    },
    select: { id: true },
  });
  await Promise.all(officials.map((o) => notify({ ...msg, userId: o.id, channels: msg.channels ?? ['IN_APP', 'EMAIL'] })));
}
