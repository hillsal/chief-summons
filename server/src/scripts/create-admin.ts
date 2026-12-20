/**
 * Creates (or promotes) a super administrator.
 * Usage: node dist/scripts/create-admin.js <email> <firstName> <lastName>
 * The password is read from ADMIN_PASSWORD, or a strong one is generated and printed once.
 */
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.js';
import { randomToken } from '../lib/crypto.js';

const [email, firstName = 'System', lastName = 'Administrator'] = process.argv.slice(2);
if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
  console.error('Usage: node dist/scripts/create-admin.js <email> [firstName] [lastName]');
  process.exit(1);
}
const password = process.env.ADMIN_PASSWORD || `${randomToken(12)}9a`;
const passwordHash = await bcrypt.hash(password, 12);
const user = await prisma.user.upsert({
  where: { email: email.toLowerCase() },
  create: { email: email.toLowerCase(), firstName, lastName, role: 'SUPER_ADMIN', staffTitle: 'Platform Administrator', passwordHash },
  update: { role: 'SUPER_ADMIN', palaceId: null, isActive: true, passwordHash },
});
await prisma.auditLog.create({ data: { action: 'SUPER_ADMIN_BOOTSTRAPPED', entityType: 'User', entityId: user.id, metadata: { email: user.email } } });
console.log(`Super administrator ready: ${user.email}`);
if (!process.env.ADMIN_PASSWORD) console.log(`Temporary password (shown once, change it after signing in): ${password}`);
await prisma.$disconnect();
