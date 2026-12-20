import { Router } from 'express';
import { z } from 'zod';
import { DocumentCategory } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { optionalText, param, parse } from '../lib/http.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { actor, type Actor } from '../middleware/auth.js';
import { upload, assertFileSignature } from '../middleware/upload.js';
import { can, caseScope, isAdminOrOfficial, summonsScope } from '../services/access.js';
import { storage, driverFor, newStorageKey } from '../services/storage/index.js';
import { audit } from '../services/audit.js';
import { recordActivity } from '../services/activity.js';
import { userSummarySelect } from '../services/users.js';

const router = Router();

async function assertCanSee(a: Actor, doc: { caseId: string | null; summonsId: string | null; uploadedById: string; category: DocumentCategory }) {
  if (doc.caseId) {
    const c = await prisma.case.findFirst({ where: { AND: [{ id: doc.caseId }, caseScope(a)] } });
    if (!c) throw notFound('Document');
    // Community members only see their own uploads and official documents.
    if (!isAdminOrOfficial(a) && doc.uploadedById !== a.id && doc.category !== 'OFFICIAL') throw notFound('Document');
    return c.palaceId;
  }
  if (doc.summonsId) {
    const s = await prisma.summons.findFirst({ where: { AND: [{ id: doc.summonsId }, summonsScope(a)] } });
    if (!s) throw notFound('Document');
    return s.palaceId;
  }
  throw notFound('Document');
}

router.post('/', upload.array('files', 5), async (req, res) => {
  const a = actor(req);
  const body = parse(
    z.object({
      caseId: z.string().uuid().optional(),
      summonsId: z.string().uuid().optional(),
      category: z.enum(DocumentCategory).default('EVIDENCE'),
      description: optionalText(300),
    }),
    req.body,
  );
  const files = (req.files as Express.Multer.File[]) ?? [];
  if (!files.length) throw badRequest('Attach at least one file');
  if (!body.caseId === !body.summonsId) throw badRequest('Provide either caseId or summonsId');
  files.forEach(assertFileSignature);

  let palaceId: string;
  if (body.caseId) {
    const c = await prisma.case.findFirst({ where: { AND: [{ id: body.caseId }, caseScope(a)] } });
    if (!c) throw notFound('Case');
    if (a.role === 'COMMUNITY_MEMBER') {
      if (c.status === 'CLOSED') throw badRequest('This case is closed');
      if (body.category === 'OFFICIAL') throw forbidden();
    } else if (!can(a, 'CASE_MANAGE') && !can(a, 'CASE_REGISTER')) throw forbidden();
    palaceId = c.palaceId;
  } else {
    const s = await prisma.summons.findFirst({ where: { AND: [{ id: body.summonsId! }, summonsScope(a)] } });
    if (!s) throw notFound('Summons');
    if (a.role === 'COMMUNITY_MEMBER' && body.category === 'OFFICIAL') throw forbidden();
    if (a.role !== 'COMMUNITY_MEMBER' && !can(a, 'SUMMONS_PREPARE')) throw forbidden();
    palaceId = s.palaceId;
  }

  const created = [];
  for (const f of files) {
    const key = newStorageKey(`palace-${palaceId}`, f.originalname);
    await storage.save(key, f.buffer, f.mimetype);
    const doc = await prisma.document.create({
      data: {
        caseId: body.caseId ?? null,
        summonsId: body.summonsId ?? null,
        uploadedById: a.id,
        originalName: f.originalname.slice(0, 200),
        mimeType: f.mimetype,
        size: f.size,
        storageKey: key,
        storageDriver: storage.name,
        category: body.category,
        description: body.description,
      },
      include: { uploadedBy: { select: userSummarySelect } },
    });
    created.push(doc);
  }
  await recordActivity({
    caseId: body.caseId,
    summonsId: body.summonsId,
    actorId: a.id,
    action: 'DOCUMENT_UPLOADED',
    description: `${files.length} document${files.length > 1 ? 's' : ''} uploaded (${body.category.toLowerCase()}): ${files.map((f) => f.originalname).join(', ')}`,
  });
  await audit(req, { action: 'DOCUMENT_UPLOADED', entityType: body.caseId ? 'Case' : 'Summons', entityId: body.caseId ?? body.summonsId, palaceId, metadata: { count: files.length } });
  res.status(201).json(created);
});

router.get('/:id/download', async (req, res) => {
  const a = actor(req);
  const doc = await prisma.document.findUnique({ where: { id: param(req, 'id') } });
  if (!doc) throw notFound('Document');
  const palaceId = await assertCanSee(a, doc);
  await audit(req, { action: 'DOCUMENT_ACCESSED', entityType: 'Document', entityId: doc.id, palaceId });
  const stream = await driverFor(doc.storageDriver).read(doc.storageKey);
  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader('Content-Length', String(doc.size));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const inline = req.query.inline === '1' && /^(image\/|application\/pdf)/.test(doc.mimeType);
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(doc.originalName)}"`);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
});

router.delete('/:id', async (req, res) => {
  const a = actor(req);
  const doc = await prisma.document.findUnique({ where: { id: param(req, 'id') } });
  if (!doc) throw notFound('Document');
  const palaceId = await assertCanSee(a, doc);
  if (doc.uploadedById !== a.id && a.role !== 'CHIEF' && a.role !== 'SUPER_ADMIN') throw forbidden('Only the uploader or the chief can delete a document');
  await driverFor(doc.storageDriver).remove(doc.storageKey).catch(() => undefined);
  await prisma.document.delete({ where: { id: doc.id } });
  await recordActivity({ caseId: doc.caseId, summonsId: doc.summonsId, actorId: a.id, action: 'DOCUMENT_DELETED', description: `Document removed: ${doc.originalName}`, isInternal: true });
  await audit(req, { action: 'DOCUMENT_DELETED', entityType: 'Document', entityId: doc.id, palaceId, metadata: { name: doc.originalName } });
  res.json({ ok: true });
});

export default router;
