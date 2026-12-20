import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import type { Palace, Summons, User } from '@prisma/client';
import { primaryClientUrl } from '../../config/env.js';

const GREEN = '#0F4D2E';
const GOLD = '#C9A227';
const CHARCOAL = '#1F2328';
const MUTED = '#5B636B';

const fmtDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtTime = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

function toBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

type SummonsFull = Summons & {
  palace: Palace;
  issuedBy: Pick<User, 'firstName' | 'lastName' | 'staffTitle' | 'role'> | null;
  case: { reference: string } | null;
};

/** Official, printable A4 summons with a verification QR code. */
export async function summonsPdf(s: SummonsFull): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 56, info: { Title: `Summons ${s.reference}`, Author: s.palace.name } });
  const W = doc.page.width;
  const H = doc.page.height;

  // Double border: green outer, gold inner
  doc.lineWidth(6).strokeColor(GREEN).rect(18, 18, W - 36, H - 36).stroke();
  doc.lineWidth(1.5).strokeColor(GOLD).rect(28, 28, W - 56, H - 56).stroke();

  // Header band
  doc.rect(28, 28, W - 56, 92).fill(GREEN);
  doc.fillColor(GOLD).font('Times-Bold').fontSize(22).text(s.palace.name.toUpperCase(), 40, 48, { width: W - 80, align: 'center' });
  doc.fillColor('#FFFFFF').font('Helvetica').fontSize(10).text(`${s.palace.traditionalArea} Traditional Area · ${s.palace.region}`, 40, 78, { width: W - 80, align: 'center' });
  if (s.palace.address || s.palace.phone) {
    doc.text([s.palace.address, s.palace.phone].filter(Boolean).join(' · '), 40, 94, { width: W - 80, align: 'center' });
  }

  doc.moveDown(4);
  doc.fillColor(CHARCOAL).font('Times-Bold').fontSize(26).text('OFFICIAL SUMMONS', 56, 150, { width: W - 112, align: 'center', characterSpacing: 2 });
  doc.moveTo(W / 2 - 80, 184).lineTo(W / 2 + 80, 184).lineWidth(2).strokeColor(GOLD).stroke();

  // Reference block
  let y = 200;
  doc.font('Helvetica').fontSize(9).fillColor(MUTED);
  doc.text('REFERENCE', 56, y).text('VERIFICATION CODE', 230, y).text('DATE ISSUED', 400, y);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(CHARCOAL);
  doc.text(s.reference, 56, y + 13).text(s.verificationCode, 230, y + 13).text(s.issuedAt ? fmtDate(s.issuedAt) : 'Not yet issued', 400, y + 13, { width: 140 });
  if (s.case) {
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(`Related case: ${s.case.reference}`, 56, y + 30);
  }

  // Recipient
  y = 260;
  doc.font('Helvetica-Bold').fontSize(10).fillColor(GREEN).text('TO:', 56, y);
  doc.font('Helvetica-Bold').fontSize(13).fillColor(CHARCOAL).text(s.recipientName, 90, y - 2);
  const contact = [s.recipientAddress, s.recipientPhone, s.recipientEmail].filter(Boolean).join('  ·  ');
  if (contact) doc.font('Helvetica').fontSize(10).fillColor(MUTED).text(contact, 90, y + 16, { width: W - 160 });

  // Body
  y = 310;
  doc.font('Times-Roman').fontSize(12).fillColor(CHARCOAL);
  doc.text(
    `By the authority of ${s.palace.name}, you are hereby summoned to appear before the Chief and Elders at the place, date and time stated below, in respect of the following matter:`,
    56, y, { width: W - 112, align: 'justify', lineGap: 3 },
  );
  y = doc.y + 12;
  doc.rect(56, y, W - 112, 4).fill(GOLD);
  doc.fillColor(CHARCOAL).font('Times-Italic').fontSize(12).text(s.reason, 66, y + 14, { width: W - 132, align: 'left', lineGap: 3 });
  y = doc.y + 18;

  // Hearing details box
  doc.roundedRect(56, y, W - 112, 78, 6).lineWidth(1).strokeColor(GREEN).stroke();
  const col = (W - 112) / 3;
  const cells: [string, string][] = [
    ['DATE', fmtDate(s.hearingDate)],
    ['TIME', fmtTime(s.hearingDate)],
    ['LOCATION', s.location],
  ];
  cells.forEach(([label, value], i) => {
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(label, 68 + i * col, y + 14);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(CHARCOAL).text(value, 68 + i * col, y + 28, { width: col - 20 });
  });
  y += 96;

  doc.font('Times-Roman').fontSize(11).fillColor(CHARCOAL).text(
    'You are required to acknowledge receipt of this summons. You may acknowledge online using the reference number above. Failure to honour this summons without reasonable cause may result in the matter being determined in your absence in accordance with custom.',
    56, y, { width: W - 112, align: 'justify', lineGap: 2 },
  );

  // Signature
  y = doc.y + 40;
  doc.moveTo(56, y + 30).lineTo(250, y + 30).lineWidth(1).strokeColor(CHARCOAL).stroke();
  const issuer = s.issuedBy ? `${s.issuedBy.firstName} ${s.issuedBy.lastName}` : '—';
  const title = s.issuedBy?.staffTitle ?? (s.issuedBy?.role === 'CHIEF' ? 'Chief' : 'Authorised Officer');
  doc.font('Helvetica-Bold').fontSize(11).text(issuer, 56, y + 36);
  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(`${title}, for and on behalf of ${s.palace.name}`, 56, y + 51, { width: 260 });

  // QR verification
  const verifyUrl = `${primaryClientUrl}/verify?ref=${encodeURIComponent(s.reference)}&code=${s.verificationCode}`;
  const qr = await QRCode.toBuffer(verifyUrl, { margin: 1, width: 220, color: { dark: GREEN, light: '#FFFFFF' } });
  doc.image(qr, W - 56 - 92, y - 10, { width: 92 });
  doc.font('Helvetica').fontSize(7).fillColor(MUTED).text('Scan to verify', W - 56 - 92, y + 84, { width: 92, align: 'center' });

  // Footer
  doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(
    `Verify the authenticity of this summons at ${primaryClientUrl}/verify using the reference and verification code.`,
    56, H - 70, { width: W - 112, align: 'center' },
  );
  if (s.status === 'PENDING') {
    doc.save().rotate(-30, { origin: [W / 2, H / 2] }).font('Helvetica-Bold').fontSize(70).fillColor('#C0392B').opacity(0.15)
      .text('DRAFT - NOT ISSUED', 0, H / 2 - 40, { width: W, align: 'center' }).restore();
  }
  return toBuffer(doc);
}

/** Generic tabular report as PDF (landscape). */
export async function tablePdf(opts: {
  title: string;
  subtitle?: string;
  columns: { header: string; key: string; width: number }[];
  rows: Record<string, unknown>[];
}): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36, bufferPages: true });
  const W = doc.page.width;
  doc.rect(0, 0, W, 64).fill(GREEN);
  doc.rect(0, 64, W, 4).fill(GOLD);
  doc.fillColor(GOLD).font('Times-Bold').fontSize(18).text(opts.title, 36, 18);
  doc.fillColor('#FFFFFF').font('Helvetica').fontSize(9).text(opts.subtitle ?? `Generated ${new Date().toLocaleString('en-GB')}`, 36, 42);

  const totalW = opts.columns.reduce((a, c) => a + c.width, 0);
  const scale = (W - 72) / totalW;
  const cols = opts.columns.map((c) => ({ ...c, w: c.width * scale }));
  let y = 84;

  const header = () => {
    doc.rect(36, y, W - 72, 20).fill('#EAF4EE');
    let x = 36;
    doc.fillColor(GREEN).font('Helvetica-Bold').fontSize(8);
    for (const c of cols) {
      doc.text(c.header.toUpperCase(), x + 4, y + 6, { width: c.w - 8, lineBreak: false, ellipsis: true });
      x += c.w;
    }
    y += 22;
  };
  header();
  doc.font('Helvetica').fontSize(8).fillColor(CHARCOAL);
  opts.rows.forEach((row, i) => {
    const heights = cols.map((c) => doc.heightOfString(String(row[c.key] ?? ''), { width: c.w - 8 }));
    const h = Math.min(Math.max(...heights, 10) + 8, 60);
    if (y + h > doc.page.height - 40) {
      doc.addPage();
      y = 36;
      header();
      doc.font('Helvetica').fontSize(8).fillColor(CHARCOAL);
    }
    if (i % 2 === 1) doc.rect(36, y - 2, W - 72, h).fill('#FBFAF6').fillColor(CHARCOAL);
    let x = 36;
    for (const c of cols) {
      doc.fillColor(CHARCOAL).text(String(row[c.key] ?? ''), x + 4, y + 2, { width: c.w - 8, height: h - 4, ellipsis: true });
      x += c.w;
    }
    y += h;
  });
  if (opts.rows.length === 0) doc.fillColor(MUTED).text('No records match the selected filters.', 36, y + 8);

  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(i);
    doc.fillColor(MUTED).fontSize(8).text(`Page ${i + 1} of ${range.count} · ${opts.rows.length} records`, 36, doc.page.height - 28, {
      width: W - 72, align: 'right', lineBreak: false,
    });
  }
  return toBuffer(doc);
}
