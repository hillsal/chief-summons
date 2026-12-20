import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../../config/env.js';

/** Normalises local numbers (e.g. 0244123456) to E.164 digits (233244123456). */
export function normalizePhone(raw: string): string {
  let p = raw.replace(/[\s()-]/g, '');
  if (p.startsWith('+')) return p.slice(1);
  if (p.startsWith('00')) return p.slice(2);
  if (p.startsWith('0')) p = env.DEFAULT_COUNTRY_CODE + p.slice(1);
  return p;
}

// ── Email ──
let transporter: Transporter | null = null;
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function emailHtml(title: string, body: string, link?: string | null) {
  return `<!doctype html><html><body style="margin:0;background:#FBFAF6;font-family:Arial,sans-serif;color:#1F2328">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
  <table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #E3E6E8;border-radius:8px;overflow:hidden">
    <tr><td style="background:#0F4D2E;padding:20px 24px;border-bottom:4px solid #C9A227">
      <span style="color:#C9A227;font-size:18px;font-weight:bold">Chief Summons Management System</span></td></tr>
    <tr><td style="padding:24px">
      <h2 style="margin:0 0 12px;color:#0F4D2E">${escapeHtml(title)}</h2>
      <p style="line-height:1.6;white-space:pre-line">${escapeHtml(body)}</p>
      ${link ? `<p style="margin-top:24px"><a href="${escapeHtml(link)}" style="background:#C9A227;color:#1F2328;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold">View details</a></p>` : ''}
    </td></tr>
    <tr><td style="padding:16px 24px;font-size:12px;color:#5B636B;border-top:1px solid #E3E6E8">This is an official communication. Do not reply to this email.</td></tr>
  </table></td></tr></table></body></html>`;
}

export async function sendEmail(to: string, subject: string, text: string, link?: string | null) {
  if (env.EMAIL_PROVIDER === 'log') {
    console.log(`[email:log] to=${to} subject="${subject}"`);
    return;
  }
  await getTransporter().sendMail({
    from: env.EMAIL_FROM,
    to,
    subject,
    text: link ? `${text}\n\n${link}` : text,
    html: emailHtml(subject, text, link),
  });
}

// ── SMS ──
async function ensureOk(res: Response, provider: string) {
  if (!res.ok) throw new Error(`${provider} responded ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

async function twilioMessage(to: string, from: string, body: string) {
  const sid = env.TWILIO_ACCOUNT_SID!;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${sid}:${env.TWILIO_AUTH_TOKEN}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: to, From: from, Body: body }),
  });
  await ensureOk(res, 'Twilio');
}

export async function sendSms(rawPhone: string, text: string) {
  const phone = normalizePhone(rawPhone);
  switch (env.SMS_PROVIDER) {
    case 'log':
      console.log(`[sms:log] to=${phone} "${text.slice(0, 80)}…"`);
      return;
    case 'twilio':
      return twilioMessage(`+${phone}`, env.TWILIO_FROM_NUMBER!, text);
    case 'hubtel': {
      const qs = new URLSearchParams({
        clientid: env.HUBTEL_CLIENT_ID!,
        clientsecret: env.HUBTEL_CLIENT_SECRET!,
        from: env.SMS_SENDER_ID,
        to: phone,
        content: text,
      });
      return ensureOk(await fetch(`https://smsc.hubtel.com/v1/messages/send?${qs}`), 'Hubtel');
    }
    case 'arkesel': {
      const res = await fetch('https://sms.arkesel.com/api/v2/sms/send', {
        method: 'POST',
        headers: { 'api-key': env.ARKESEL_API_KEY!, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: env.SMS_SENDER_ID, message: text, recipients: [phone] }),
      });
      return ensureOk(res, 'Arkesel');
    }
  }
}

// ── WhatsApp ──
export async function sendWhatsapp(rawPhone: string, text: string) {
  const phone = normalizePhone(rawPhone);
  if (env.WHATSAPP_PROVIDER === 'log') {
    console.log(`[whatsapp:log] to=${phone} "${text.slice(0, 80)}…"`);
    return;
  }
  return twilioMessage(`whatsapp:+${phone}`, env.TWILIO_WHATSAPP_FROM!, text);
}
