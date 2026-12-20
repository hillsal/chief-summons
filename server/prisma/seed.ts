/* Demo data for development. Run: npm run db:seed (idempotent: clears and recreates). */
import bcrypt from 'bcryptjs';
import { PrismaClient, type CaseType, type CaseStatus } from '@prisma/client';
import { encrypt, verificationCode } from '../src/lib/crypto.js';
import { generateReference } from '../src/lib/references.js';

const prisma = new PrismaClient();
const PASSWORD = 'Password123!';
const days = (n: number) => new Date(Date.now() + n * 86400_000);
const at = (d: Date, h: number, m = 0) => {
  const x = new Date(d);
  x.setHours(h, m, 0, 0);
  return x;
};

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed demo data in production');
  console.log('Clearing existing data…');
  await prisma.$transaction([
    prisma.activityEvent.deleteMany(), prisma.auditLog.deleteMany(), prisma.notification.deleteMany(), prisma.document.deleteMany(),
    prisma.statement.deleteMany(), prisma.hearing.deleteMany(), prisma.summons.deleteMany(), prisma.recommendation.deleteMany(),
    prisma.contactMessage.deleteMany(), prisma.case.deleteMany(), prisma.refreshToken.deleteMany(), prisma.passwordResetToken.deleteMany(),
    prisma.user.deleteMany(), prisma.palace.deleteMany(), prisma.sequence.deleteMany(), prisma.systemSetting.deleteMany(),
  ]);

  const hash = await bcrypt.hash(PASSWORD, 12);

  const aburaso = await prisma.palace.create({
    data: {
      name: 'Aburaso Royal Palace', code: 'ABURASO', traditionalArea: 'Aburaso', region: 'Ashanti Region',
      address: 'Palace Road, Aburaso', phone: '+233 32 200 1100', email: 'info@aburaso-palace.example',
      description: 'Seat of the Aburasohene and the Aburaso Traditional Council.',
    },
  });
  const nkwanta = await prisma.palace.create({
    data: {
      name: 'Nkwanta Traditional Palace', code: 'NKWANTA', traditionalArea: 'Nkwanta', region: 'Oti Region',
      address: 'Chief’s Lane, Nkwanta', phone: '+233 36 200 2200', email: 'info@nkwanta-palace.example',
      description: 'Administrative seat of the Nkwanta Traditional Area.',
    },
  });

  const mk = (d: Parameters<typeof prisma.user.create>[0]['data']) => prisma.user.create({ data: { passwordHash: hash, ...d } });

  const admin = await mk({ firstName: 'System', lastName: 'Administrator', email: 'admin@csms.example', phone: '+233200000001', role: 'SUPER_ADMIN', staffTitle: 'Platform Administrator' });
  const chief = await mk({ firstName: 'Nana Kwame', lastName: 'Asante II', email: 'chief@aburaso.example', phone: '+233200000010', role: 'CHIEF', palaceId: aburaso.id, staffTitle: 'Aburasohene' });
  const chief2 = await mk({ firstName: 'Nana Yaw', lastName: 'Boateng', email: 'chief@nkwanta.example', phone: '+233200000020', role: 'CHIEF', palaceId: nkwanta.id, staffTitle: 'Nkwantahene' });
  const secretary = await mk({
    firstName: 'Ama', lastName: 'Owusu', email: 'secretary@aburaso.example', phone: '+233200000011', role: 'PALACE_STAFF', palaceId: aburaso.id,
    staffTitle: 'Palace Secretary', permissions: ['CASE_REGISTER', 'CASE_MANAGE', 'CASE_ASSIGN', 'SUMMONS_PREPARE', 'HEARING_MANAGE', 'RECOMMENDATION_RESPOND', 'REPORTS_VIEW'],
  });
  const linguist = await mk({
    firstName: 'Kofi', lastName: 'Mensah', email: 'linguist@aburaso.example', phone: '+233200000012', role: 'PALACE_STAFF', palaceId: aburaso.id,
    staffTitle: 'Okyeame (Linguist)', permissions: ['CASE_MANAGE', 'SUMMONS_PREPARE', 'SUMMONS_ISSUE', 'HEARING_MANAGE'],
  });
  const clerk = await mk({
    firstName: 'Esi', lastName: 'Darko', email: 'clerk@nkwanta.example', phone: '+233200000021', role: 'PALACE_STAFF', palaceId: nkwanta.id,
    staffTitle: 'Registry Clerk', permissions: ['CASE_REGISTER', 'CASE_MANAGE', 'SUMMONS_PREPARE', 'HEARING_MANAGE'],
  });
  const member = await mk({
    firstName: 'Yaa', lastName: 'Agyeman', email: 'member@csms.example', phone: '0244000100', role: 'COMMUNITY_MEMBER',
    address: 'House No. 12, Aburaso', nationalIdEnc: encrypt('GHA-123456789-0'),
  });
  const member2 = await mk({ firstName: 'Kwabena', lastName: 'Osei', email: 'kwabena@csms.example', phone: '0244000200', role: 'COMMUNITY_MEMBER', address: 'Market Street, Aburaso' });
  const member3 = await mk({ firstName: 'Abena', lastName: 'Frimpong', email: 'abena@csms.example', phone: '0244000300', role: 'COMMUNITY_MEMBER', address: 'Nkwanta New Town' });

  type Seed = {
    palace: typeof aburaso; type: CaseType; status: CaseStatus; title: string; description: string; complainant: typeof member;
    respondent?: { name: string; phone?: string; email?: string; address?: string }; assigned?: typeof secretary; ageDays: number;
    priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'; confidential?: boolean;
  };
  const caseSeeds: Seed[] = [
    { palace: aburaso, type: 'LAND_DISPUTE', status: 'HEARING_SCHEDULED', title: 'Boundary encroachment on family farmland at Kokoben', description: 'My neighbour has moved the boundary markers of our family farmland by about 20 metres and begun clearing the land for cultivation without consent of the family head.', complainant: member, respondent: { name: 'Kwabena Osei', phone: '0244000200', email: 'kwabena@csms.example', address: 'Market Street, Aburaso' }, assigned: secretary, ageDays: 40, priority: 'HIGH' },
    { palace: aburaso, type: 'FAMILY_DISPUTE', status: 'IN_MEDIATION', title: 'Disagreement over succession to family headship', description: 'Members of the Asona family disagree on who should succeed the late Opanin Kofi as family head. We request the intervention of the chief to mediate.', complainant: member, respondent: { name: 'Opanin Yeboah', phone: '0244000999' }, assigned: linguist, ageDays: 75, confidential: true },
    { palace: aburaso, type: 'COMPLAINT', status: 'SUBMITTED', title: 'Noise nuisance from late-night drinking spot', description: 'A drinking spot near the community school plays loud music until 3am every weekend, disturbing residents and school children.', complainant: member2, respondent: { name: 'Owner, Joy Spot', address: 'Near Aburaso M/A School' }, ageDays: 2 },
    { palace: aburaso, type: 'PROPERTY_DISPUTE', status: 'UNDER_REVIEW', title: 'Unpaid rent and refusal to vacate family house', description: 'A tenant in our family house has not paid rent for eleven months and refuses to vacate despite several appeals by the family.', complainant: member2, respondent: { name: 'Mr. Daniel Addo', phone: '0244000777' }, assigned: secretary, ageDays: 9 },
    { palace: aburaso, type: 'PETITION', status: 'RESOLVED', title: 'Petition for repair of the community borehole', description: 'The only borehole serving the Zongo community has been broken for three months. We petition the chief to intervene with the assembly.', complainant: member, ageDays: 120 },
    { palace: aburaso, type: 'COMMUNITY_DISPUTE', status: 'ACCEPTED', title: 'Dispute over use of the community market square', description: 'Two groups of traders dispute the allocation of spaces in the community market square on market days, leading to frequent confrontations.', complainant: member2, assigned: linguist, ageDays: 20 },
    { palace: aburaso, type: 'SUMMONS_REQUEST', status: 'SUBMITTED', title: 'Request to summon a debtor who refuses to pay', description: 'I lent GH₵ 5,000 to a community member for his business two years ago. He has refused to pay back despite many reminders. I request that he be summoned.', complainant: member, respondent: { name: 'Kwaku Amoah', phone: '0244000555' }, ageDays: 1 },
    { palace: aburaso, type: 'MEDIATION_REQUEST', status: 'CLOSED', title: 'Mediation between two church groups on land use', description: 'Two church groups are in disagreement over the use of a plot donated by the stool. We request traditional mediation.', complainant: member2, ageDays: 200 },
    { palace: aburaso, type: 'CHIEF_INTERVENTION', status: 'REJECTED', title: 'Request to stop a road construction project', description: 'We request the chief to stop the district assembly road construction that passes near the family cemetery.', complainant: member, ageDays: 60, priority: 'LOW' },
    { palace: nkwanta, type: 'LAND_DISPUTE', status: 'UNDER_REVIEW', title: 'Sale of the same plot to two buyers', description: 'A caretaker sold the same plot of stool land to two different buyers, and both are now claiming ownership and have started construction.', complainant: member3, respondent: { name: 'Mr. Peter Agbeko', phone: '0244000888' }, assigned: clerk, ageDays: 14, priority: 'URGENT' },
    { palace: nkwanta, type: 'COMPLAINT', status: 'SUBMITTED', title: 'Illegal sand winning near the river', description: 'Some young men are engaged in illegal sand winning along the river bank, destroying farms and polluting the water.', complainant: member3, ageDays: 3 },
  ];

  const created = [];
  for (const s of caseSeeds) {
    const createdAt = days(-s.ageDays);
    const c = await prisma.case.create({
      data: {
        reference: await generateReference('CSM', s.palace.code),
        palaceId: s.palace.id, type: s.type, status: s.status, priority: s.priority ?? 'NORMAL', title: s.title, description: s.description,
        isConfidential: s.confidential ?? false, complainantId: s.complainant.id, complainantName: `${s.complainant.firstName} ${s.complainant.lastName}`,
        complainantPhone: s.complainant.phone, complainantEmail: s.complainant.email, respondentName: s.respondent?.name, respondentPhone: s.respondent?.phone,
        respondentEmail: s.respondent?.email, respondentAddress: s.respondent?.address, assignedToId: s.assigned?.id, createdById: s.complainant.id,
        location: s.palace.name.split(' ')[0], createdAt, updatedAt: createdAt,
        resolvedAt: s.status === 'RESOLVED' || s.status === 'CLOSED' ? days(-s.ageDays + 25) : null,
        decisionNote: s.status === 'REJECTED' ? 'The matter falls under the jurisdiction of the District Assembly. Please engage the Assembly directly.' : null,
      },
    });
    await prisma.activityEvent.create({ data: { caseId: c.id, actorId: s.complainant.id, action: 'CASE_CREATED', description: 'Submitted online', createdAt } });
    if (s.status !== 'SUBMITTED') {
      await prisma.activityEvent.create({ data: { caseId: c.id, actorId: chief.id, action: 'STATUS_CHANGED', description: `Status changed to ${s.status.replace('_', ' ').toLowerCase()}`, createdAt: days(-s.ageDays + 2) } });
    }
    created.push(c);
  }
  const [landCase, familyCase] = created;

  await prisma.statement.createMany({
    data: [
      { caseId: landCase.id, partyName: 'Yaa Agyeman', partyRole: 'COMPLAINANT', contentEnc: encrypt('The boundary was marked with nim trees planted by my grandfather in 1965. The trees on the eastern side were cut down last month.'), recordedById: secretary.id },
      { caseId: landCase.id, partyName: 'Opanin Kwadwo Badu', partyRole: 'ELDER', contentEnc: encrypt('I witnessed the original allocation of the land by the late Aburasohene. The eastern boundary was the stream.'), recordedById: secretary.id },
      { caseId: familyCase.id, partyName: 'Opanin Yeboah', partyRole: 'RESPONDENT', contentEnc: encrypt('By custom, the headship passes to the eldest nephew through the maternal line. I am that nephew.'), recordedById: linguist.id },
    ],
  });

  await prisma.hearing.createMany({
    data: [
      { caseId: landCase.id, scheduledAt: at(days(5), 10), location: 'Aburaso Palace Courtyard', createdById: secretary.id },
      { caseId: familyCase.id, scheduledAt: at(days(-10), 9), location: 'Aburaso Palace, Council Chamber', status: 'HELD', outcome: 'Both parties presented their positions. The elders will consult the family lineage records before the next sitting.', outcomeNotesEnc: encrypt('Tension between the two factions. Consider closed-door mediation.'), createdById: linguist.id },
      { caseId: familyCase.id, scheduledAt: at(days(12), 9), location: 'Aburaso Palace, Council Chamber', createdById: linguist.id },
      { caseId: created[5].id, scheduledAt: at(days(8), 14), location: 'Aburaso Market Square', createdById: secretary.id },
    ],
  });

  const mkSummons = async (d: { palace: typeof aburaso; caseId?: string; name: string; phone?: string; email?: string; address?: string; userId?: string; reason: string; date: Date; location: string; status: 'PENDING' | 'ISSUED' | 'DELIVERED' | 'ACKNOWLEDGED' | 'RESCHEDULED' | 'CLOSED'; issuer?: typeof chief; preparer: typeof secretary }) => {
    const s = await prisma.summons.create({
      data: {
        reference: await generateReference('SUM', d.palace.code), verificationCode: verificationCode(), palaceId: d.palace.id, caseId: d.caseId,
        recipientName: d.name, recipientPhone: d.phone, recipientEmail: d.email, recipientAddress: d.address, recipientUserId: d.userId,
        reason: d.reason, hearingDate: d.date, location: d.location, status: d.status, preparedById: d.preparer.id,
        issuedById: d.status === 'PENDING' ? null : (d.issuer ?? chief).id, issuedAt: d.status === 'PENDING' ? null : days(-3),
        deliveredAt: ['DELIVERED', 'ACKNOWLEDGED'].includes(d.status) ? days(-2) : null, deliveryMethod: ['DELIVERED', 'ACKNOWLEDGED'].includes(d.status) ? 'SMS & Email' : null,
        acknowledgedAt: d.status === 'ACKNOWLEDGED' ? days(-1) : null, closedAt: d.status === 'CLOSED' ? days(-20) : null,
        closingNote: d.status === 'CLOSED' ? 'Recipient appeared and the matter was settled.' : null,
      },
    });
    await prisma.activityEvent.create({ data: { summonsId: s.id, caseId: d.caseId, actorId: d.preparer.id, action: 'SUMMONS_PREPARED', description: `Summons ${s.reference} prepared`, isInternal: true } });
    if (d.status !== 'PENDING') await prisma.activityEvent.create({ data: { summonsId: s.id, caseId: d.caseId, actorId: (d.issuer ?? chief).id, action: 'SUMMONS_ISSUED', description: 'Summons approved and issued' } });
    return s;
  };

  await mkSummons({ palace: aburaso, caseId: landCase.id, name: 'Kwabena Osei', phone: '0244000200', email: 'kwabena@csms.example', address: 'Market Street, Aburaso', userId: member2.id, reason: 'To answer to a complaint of encroachment on the family farmland of the Agyeman family at Kokoben (Case CSM-ABURASO).', date: at(days(5), 10), location: 'Aburaso Palace Courtyard', status: 'DELIVERED', preparer: secretary });
  await mkSummons({ palace: aburaso, caseId: familyCase.id, name: 'Opanin Yeboah', phone: '0244000999', reason: 'To appear before the Aburasohene and elders for the continuation of mediation on the succession to the Asona family headship.', date: at(days(12), 9), location: 'Aburaso Palace, Council Chamber', status: 'ACKNOWLEDGED', issuer: linguist, preparer: linguist });
  await mkSummons({ palace: aburaso, caseId: created[3].id, name: 'Mr. Daniel Addo', phone: '0244000777', address: 'Family House, Aburaso', reason: 'To answer to a complaint of non-payment of rent for eleven months and refusal to vacate the family house.', date: at(days(15), 11), location: 'Aburaso Palace Courtyard', status: 'PENDING', preparer: secretary });
  await mkSummons({ palace: aburaso, name: 'Yaa Agyeman', phone: '0244000100', email: 'member@csms.example', userId: member.id, reason: 'To appear as a witness in the market square allocation dispute between the traders’ associations.', date: at(days(8), 14), location: 'Aburaso Market Square', status: 'ISSUED', preparer: secretary });
  await mkSummons({ palace: aburaso, name: 'Kwame Nkrumah Adjei', phone: '0244000444', reason: 'To answer to a complaint of desecration of the sacred grove on a forbidden day.', date: days(-25), location: 'Aburaso Palace Courtyard', status: 'CLOSED', preparer: linguist });
  await mkSummons({ palace: nkwanta, caseId: created[9].id, name: 'Mr. Peter Agbeko', phone: '0244000888', reason: 'To answer to a complaint concerning the double sale of stool land at Nkwanta New Town.', date: at(days(6), 10), location: 'Nkwanta Palace', status: 'ISSUED', issuer: chief2, preparer: clerk });

  await prisma.recommendation.createMany({
    data: [
      { reference: await generateReference('REC', aburaso.code), palaceId: aburaso.id, submittedById: member.id, category: 'SYSTEM_FEATURE', title: 'Allow summons acknowledgement by USSD', description: 'Many elderly people do not use smartphones. Please allow them to acknowledge summons by dialling a short code.', status: 'UNDER_REVIEW' },
      { reference: await generateReference('REC', aburaso.code), palaceId: aburaso.id, submittedById: member2.id, category: 'COMMUNITY_DEVELOPMENT', title: 'Community clean-up exercise every last Saturday', description: 'The palace should organise a monthly community clean-up exercise to keep the town clean and prevent disease.', status: 'APPROVED', response: 'Approved. The first exercise will be announced at the next community durbar.', respondedById: chief.id, respondedAt: days(-5) },
      { reference: await generateReference('REC', aburaso.code), palaceId: aburaso.id, submittedById: member.id, category: 'ADMINISTRATION', title: 'Publish palace sitting days', description: 'Please publish the days the chief sits to hear cases so that people do not travel to the palace in vain.', status: 'PENDING' },
      { reference: await generateReference('REC', nkwanta.code), palaceId: nkwanta.id, submittedById: member3.id, category: 'NEW_SERVICE', title: 'Online registration of stool land leases', description: 'Allow people to apply for and register stool land leases online to reduce double sales of land.', status: 'PENDING' },
    ],
  });

  await prisma.contactMessage.createMany({
    data: [
      { palaceId: aburaso.id, name: 'Akosua Boakye', email: 'akosua@example.com', subject: 'Request for an audience with Nana', message: 'I would like to request an audience with Nana to discuss the upcoming festival preparations.' },
      { palaceId: nkwanta.id, name: 'Joseph Tetteh', phone: '0244111222', subject: 'Enquiry about land documentation', message: 'How can I verify whether a plot I want to buy is genuine stool land?' },
    ],
  });

  await prisma.notification.createMany({
    data: [
      { userId: member.id, channel: 'IN_APP', status: 'SENT', title: 'Hearing scheduled', body: 'A hearing for your land dispute case has been scheduled.', link: `/app/cases/${landCase.id}` },
      { userId: member.id, channel: 'IN_APP', status: 'SENT', title: 'Official summons from Aburaso Royal Palace', body: 'You have been summoned to appear as a witness.', link: '/app/summons' },
      { userId: chief.id, channel: 'IN_APP', status: 'SENT', title: 'Summons awaiting approval', body: 'A summons for Mr. Daniel Addo is awaiting your approval.', link: '/app/summons?status=PENDING' },
    ],
  });

  // Spread some resolved cases over past months so the trend chart has history.
  for (let m = 1; m <= 8; m++) {
    for (let i = 0; i < (m % 3) + 1; i++) {
      const createdAt = days(-30 * m - i * 3);
      await prisma.case.create({
        data: {
          reference: await generateReference('CSM', aburaso.code), palaceId: aburaso.id, type: (['COMPLAINT', 'LAND_DISPUTE', 'FAMILY_DISPUTE', 'PETITION'] as CaseType[])[(m + i) % 4],
          status: 'CLOSED', title: `Historical matter ${m}-${i + 1}`, description: 'Archived case from palace records digitised into the system.', complainantName: 'Archived record',
          createdById: secretary.id, createdAt, resolvedAt: new Date(createdAt.getTime() + 20 * 86400_000),
        },
      });
    }
  }

  await prisma.auditLog.create({ data: { actorId: admin.id, action: 'SYSTEM_SEEDED', entityType: 'System', metadata: { note: 'Demo data created' } } });

  console.log('\n✅ Seed complete. Demo accounts (password for all: %s)', PASSWORD);
  console.table([
    { role: 'Super Admin', email: admin.email },
    { role: 'Chief (Aburaso)', email: chief.email },
    { role: 'Chief (Nkwanta)', email: chief2.email },
    { role: 'Palace Secretary (Aburaso)', email: secretary.email },
    { role: 'Linguist, can issue summons (Aburaso)', email: linguist.email },
    { role: 'Registry Clerk (Nkwanta)', email: clerk.email },
    { role: 'Community Member', email: member.email },
    { role: 'Community Member', email: member2.email },
  ]);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
