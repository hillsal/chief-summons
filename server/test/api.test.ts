/**
 * End-to-end API tests against a real PostgreSQL test database.
 * Run with: npm test  (uses DATABASE_URL_TEST, migrated and seeded by the script)
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

let server: Server;
let base: string;
const tokens: Record<string, string> = {};

async function api(path: string, opts: { method?: string; token?: string; body?: unknown } = {}) {
  const res = await fetch(base + path, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const type = res.headers.get('content-type') ?? '';
  const data = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data: data as any, headers: res.headers };
}

async function eventually<T>(fn: () => Promise<T | null>, timeoutMs = 3000): Promise<T | null> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = await fn();
    if (v || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 50));
  }
}

const login = async (email: string) => {
  const r = await api('/api/auth/login', { body: { email, password: 'Password123!' } });
  assert.equal(r.status, 200, `login ${email}: ${JSON.stringify(r.data)}`);
  return r.data.accessToken as string;
};

before(async () => {
  server = createApp().listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  for (const [k, email] of Object.entries({
    admin: 'admin@csms.example', chief: 'chief@aburaso.example', chief2: 'chief@nkwanta.example', secretary: 'secretary@aburaso.example',
    linguist: 'linguist@aburaso.example', clerk: 'clerk@nkwanta.example', member: 'member@csms.example', member2: 'kwabena@csms.example',
  })) tokens[k] = await login(email);
});
after(async () => {
  server.close();
  await prisma.$disconnect();
});

test('rejects invalid credentials and unauthenticated access', async () => {
  const bad = await api('/api/auth/login', { body: { email: 'chief@aburaso.example', password: 'wrong-password1' } });
  assert.equal(bad.status, 401);
  assert.equal((await api('/api/cases')).status, 401);
  assert.equal((await api('/api/cases', { token: 'garbage' })).status, 401);
});

test('registration creates a community member and enforces password policy', async () => {
  const weak = await api('/api/auth/register', { body: { firstName: 'T', lastName: 'U', email: 'weak@test.example', phone: '0244999000', password: 'short' } });
  assert.equal(weak.status, 400);
  const ok = await api('/api/auth/register', { body: { firstName: 'Test', lastName: 'User', email: `new${Date.now()}@test.example`, phone: '0244999001', password: 'GoodPass123' } });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.user.role, 'COMMUNITY_MEMBER');
  assert.equal(ok.data.user.passwordHash, undefined);
  assert.match(ok.headers.get('set-cookie') ?? '', /csms_rt=.*HttpOnly/i);
});

test('role-based access: community members cannot reach admin or staff endpoints', async () => {
  assert.equal((await api('/api/users', { token: tokens.member })).status, 403);
  assert.equal((await api('/api/staff', { token: tokens.member })).status, 403);
  assert.equal((await api('/api/audit', { token: tokens.secretary })).status, 403);
  assert.equal((await api('/api/palaces', { token: tokens.chief })).status, 403);
});

let caseId = '';
let caseRef = '';
test('community member submits a complaint and receives a unique reference', async () => {
  const palaces = await api('/api/public/palaces');
  const aburaso = palaces.data.find((p: any) => p.code === 'ABURASO');
  const r = await api('/api/cases', {
    token: tokens.member,
    body: { palaceId: aburaso.id, type: 'COMPLAINT', title: 'Test complaint about a stray cattle herd', description: 'Cattle from a neighbouring herd destroy crops on my farm every week.', respondentName: 'Herdsman', isConfidential: false },
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.match(r.data.reference, /^CSM-ABURASO-\d{4}-\d{6}$/);
  assert.equal(r.data.status, 'SUBMITTED');
  caseId = r.data.id;
  caseRef = r.data.reference;
  // Notifications are dispatched asynchronously (never blocking the response), so poll briefly.
  const inApp = await eventually(() => prisma.notification.findFirst({ where: { channel: 'IN_APP', title: { contains: caseRef } } }));
  assert.ok(inApp, 'acknowledgement notification created');
});

test('palace isolation: officials of another palace cannot see the case', async () => {
  assert.equal((await api(`/api/cases/${caseId}`, { token: tokens.clerk })).status, 404);
  assert.equal((await api(`/api/cases/${caseId}`, { token: tokens.chief2 })).status, 404);
  assert.equal((await api(`/api/cases/${caseId}`, { token: tokens.member2 })).status, 404);
  assert.equal((await api(`/api/cases/${caseId}`, { token: tokens.secretary })).status, 200);
});

test('case workflow: staff cannot approve; chief approves; hearing is scheduled', async () => {
  const staffApprove = await api(`/api/cases/${caseId}/status`, { token: tokens.secretary, body: { status: 'ACCEPTED' } });
  assert.equal(staffApprove.status, 403);
  assert.equal((await api(`/api/cases/${caseId}/status`, { token: tokens.secretary, body: { status: 'UNDER_REVIEW' } })).status, 200);
  const invalid = await api(`/api/cases/${caseId}/status`, { token: tokens.chief, body: { status: 'RESOLVED' } });
  assert.equal(invalid.status, 400, 'invalid transition rejected');
  assert.equal((await api(`/api/cases/${caseId}/status`, { token: tokens.chief, body: { status: 'ACCEPTED', note: 'Accepted for hearing' } })).status, 200);
  const h = await api('/api/hearings', { token: tokens.secretary, body: { caseId, scheduledAt: new Date(Date.now() + 7 * 86400_000).toISOString(), location: 'Palace Courtyard' } });
  assert.equal(h.status, 201);
  const detail = await api(`/api/cases/${caseId}`, { token: tokens.member });
  assert.equal(detail.data.status, 'HEARING_SCHEDULED');
  assert.equal(detail.data.statements.length, 0, 'community member does not see statements');
});

test('statements are encrypted at rest and readable by officials', async () => {
  const r = await api(`/api/cases/${caseId}/statements`, { token: tokens.secretary, body: { partyName: 'Witness A', partyRole: 'WITNESS', content: 'I saw the cattle on the farm on Monday.' } });
  assert.equal(r.status, 201);
  const raw = await prisma.statement.findUniqueOrThrow({ where: { id: r.data.id } });
  assert.ok(raw.contentEnc.startsWith('v1:'));
  assert.ok(!raw.contentEnc.includes('cattle'));
  const detail = await api(`/api/cases/${caseId}`, { token: tokens.chief });
  assert.equal(detail.data.statements[0].content, 'I saw the cattle on the farm on Monday.');
});

let summonsId = '';
test('summons: staff without delegation can prepare but not issue', async () => {
  const r = await api('/api/summons', {
    token: tokens.secretary,
    body: { caseId, recipientName: 'Kwabena Osei', recipientPhone: '0244000200', reason: 'To answer to a complaint of crop destruction by cattle.', hearingDate: new Date(Date.now() + 7 * 86400_000).toISOString(), location: 'Palace Courtyard', issueNow: true },
  });
  assert.equal(r.status, 201);
  assert.equal(r.data.status, 'PENDING', 'issueNow ignored without SUMMONS_ISSUE');
  assert.match(r.data.reference, /^SUM-ABURASO-\d{4}-\d{6}$/);
  summonsId = r.data.id;
  assert.equal((await api(`/api/summons/${summonsId}/issue`, { token: tokens.secretary, body: {} })).status, 403);
  // recipient account was matched by phone, but cannot see it before issue
  assert.equal((await api(`/api/summons/${summonsId}`, { token: tokens.member2 })).status, 404);
});

test('summons: delegated linguist issues; recipient views, acknowledges; PDF generated', async () => {
  const issued = await api(`/api/summons/${summonsId}/issue`, { token: tokens.linguist, body: {} });
  assert.equal(issued.status, 200);
  assert.equal(issued.data.status, 'ISSUED');
  const view = await api(`/api/summons/${summonsId}`, { token: tokens.member2 });
  assert.equal(view.status, 200);
  assert.equal(view.data.status, 'DELIVERED', 'viewing online marks it delivered');
  const ack = await api(`/api/summons/${summonsId}/acknowledge`, { token: tokens.member2, body: { response: 'I will attend.' } });
  assert.equal(ack.data.status, 'ACKNOWLEDGED');
  const pdf = await api(`/api/summons/${summonsId}/pdf`, { token: tokens.member2 });
  assert.equal(pdf.status, 200);
  assert.equal((pdf.data as Buffer).subarray(0, 4).toString(), '%PDF');
  const resched = await api(`/api/summons/${summonsId}/reschedule`, { token: tokens.secretary, body: { hearingDate: new Date(Date.now() + 10 * 86400_000).toISOString(), reason: 'Chief travelling' } });
  assert.equal(resched.data.status, 'RESCHEDULED');
});

test('public verification and case tracking', async () => {
  const s = await prisma.summons.findUniqueOrThrow({ where: { id: summonsId } });
  const ok = await api(`/api/public/summons/verify?ref=${s.reference}&code=${s.verificationCode}`);
  assert.equal(ok.data.valid, true);
  assert.equal(ok.data.recipientName, 'Kwabena O.');
  const fake = await api(`/api/public/summons/verify?ref=${s.reference}&code=WRONG123`);
  assert.equal(fake.data.valid, false);
  const tracked = await api(`/api/public/cases/track?ref=${caseRef}&contact=%2B233244000100`);
  assert.equal(tracked.status, 200, 'phone in international format matches');
  assert.equal(tracked.data.status, 'HEARING_SCHEDULED');
  assert.ok(tracked.data.timeline.every((e: any) => !('isInternal' in e)));
  assert.equal((await api(`/api/public/cases/track?ref=${caseRef}&contact=0200000000`)).status, 404);
});

test('staff permissions: only a chief can delegate SUMMONS_ISSUE', async () => {
  const staff = await api('/api/staff', { token: tokens.chief });
  const clerkLike = staff.data.find((s: any) => s.email === 'secretary@aburaso.example');
  assert.equal((await api(`/api/staff/${clerkLike.id}`, { method: 'PATCH', token: tokens.secretary, body: { permissions: ['SUMMONS_ISSUE'] } })).status, 403);
  const created = await api('/api/staff', { token: tokens.chief, body: { firstName: 'New', lastName: 'Officer', email: `officer${Date.now()}@test.example`, staffTitle: 'Court Clerk' } });
  assert.equal(created.status, 201);
  assert.deepEqual(created.data.user.permissions.sort(), ['CASE_MANAGE', 'CASE_REGISTER', 'HEARING_MANAGE', 'SUMMONS_PREPARE']);
  assert.ok(created.data.inviteLink?.includes('/reset-password?token='));
});

test('recommendations: submit, respond, notify', async () => {
  const palaces = await api('/api/public/palaces');
  const r = await api('/api/recommendations', { token: tokens.member, body: { palaceId: palaces.data[0].id, category: 'SYSTEM_FEATURE', title: 'Add Twi language support', description: 'Please add Twi translations so that more people can use the system.' } });
  assert.equal(r.status, 201);
  assert.match(r.data.reference, /^REC-/);
  const resp = await api(`/api/recommendations/${r.data.id}/respond`, { token: tokens.chief, body: { status: 'APPROVED', response: 'Great idea, we will add it.' } });
  assert.equal(resp.data.status, 'APPROVED');
});

test('dashboard, reports and audit trail', async () => {
  const dash = await api('/api/dashboard', { token: tokens.chief });
  assert.equal(dash.data.kind, 'official');
  assert.ok(dash.data.stats.totalCases > 0);
  assert.equal(dash.data.charts.monthly.length, 12);
  const xlsx = await api('/api/reports/cases?format=xlsx', { token: tokens.chief });
  assert.equal((xlsx.data as Buffer).subarray(0, 2).toString(), 'PK');
  const pdf = await api('/api/reports/summons?format=pdf', { token: tokens.admin });
  assert.equal((pdf.data as Buffer).subarray(0, 4).toString(), '%PDF');
  const logs = await api('/api/audit?action=SUMMONS_ISSUED', { token: tokens.chief });
  assert.ok(logs.data.items.some((l: any) => l.entityId === summonsId));
  const otherPalace = await api('/api/audit?action=SUMMONS_ISSUED', { token: tokens.chief2 });
  assert.ok(!otherPalace.data.items.some((l: any) => l.entityId === summonsId), 'audit scoped to palace');
});

test('refresh token rotation detects reuse', async () => {
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'member@csms.example', password: 'Password123!' }) });
  const cookie = r.headers.get('set-cookie')!.split(';')[0];
  const first = await fetch(base + '/api/auth/refresh', { method: 'POST', headers: { cookie } });
  assert.equal(first.status, 200);
  const reuse = await fetch(base + '/api/auth/refresh', { method: 'POST', headers: { cookie } });
  assert.equal(reuse.status, 401);
});
