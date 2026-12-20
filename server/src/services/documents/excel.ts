import ExcelJS from 'exceljs';

export async function tableXlsx(opts: {
  title: string;
  columns: { header: string; key: string; width: number }[];
  rows: Record<string, unknown>[];
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Chief Summons Management System';
  wb.created = new Date();
  const ws = wb.addWorksheet(opts.title.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = opts.columns.map((c) => ({ header: c.header, key: c.key, width: Math.max(10, c.width) }));
  ws.addRows(opts.rows);
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: 'FFC9A227' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F4D2E' } };
  header.alignment = { vertical: 'middle' };
  header.height = 22;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: opts.columns.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
