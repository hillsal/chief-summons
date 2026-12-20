import { useState } from 'react';
import { FileSpreadsheet, FileText, Eye } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api, downloadFile } from '../../lib/api';
import { usePalaces } from '../../lib/usePalaces';
import { CASE_STATUSES, REC_STATUSES, SUMMONS_STATUSES, humanize } from '../../lib/format';
import { Field, PageHeader, useAction } from '../../components/ui';

const REPORTS = [
  { key: 'cases', title: 'Cases', text: 'All complaints, disputes and petitions with status and assignment.', statuses: CASE_STATUSES },
  { key: 'summons', title: 'Summons', text: 'Summons prepared and issued, with recipients and hearing dates.', statuses: SUMMONS_STATUSES },
  { key: 'hearings', title: 'Hearings', text: 'Hearing schedule and recorded outcomes.', statuses: ['SCHEDULED', 'RESCHEDULED', 'HELD', 'ADJOURNED', 'CANCELLED'] },
  { key: 'recommendations', title: 'Recommendations', text: 'Community recommendations and palace responses.', statuses: REC_STATUSES },
  { key: 'staff', title: 'Staff activity', text: 'Officials, workload and actions recorded.', statuses: [] },
];

export default function Reports() {
  const { user } = useAuth();
  const palaces = usePalaces();
  const [type, setType] = useState('cases');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [palaceId, setPalaceId] = useState('');
  const [preview, setPreview] = useState<any>(null);
  const { busy, run } = useAction();
  const report = REPORTS.find((r) => r.key === type)!;
  const query = { from: from || undefined, to: to ? `${to}T23:59:59` : undefined, status, palaceId };

  return (
    <>
      <PageHeader title="Reports" subtitle="Generate and download reports in PDF or Excel" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3">
          {REPORTS.map((r) => (
            <button key={r.key} onClick={() => { setType(r.key); setStatus(''); setPreview(null); }} className={`card block w-full p-4 text-left transition ${type === r.key ? 'border-forest-600 ring-2 ring-forest-600/20' : 'hover:border-charcoal-300'}`}>
              <p className="font-semibold text-forest-900">{r.title}</p>
              <p className="text-sm text-charcoal-600">{r.text}</p>
            </button>
          ))}
        </div>
        <div className="space-y-6 lg:col-span-2">
          <section className="card p-5 sm:p-6">
            <h2 className="mb-4 font-sans text-base font-semibold">{report.title} report: filters</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="From"><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
              <Field label="To"><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
              {report.statuses.length > 0 && (
                <Field label="Status">
                  <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="">All</option>
                    {report.statuses.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                  </select>
                </Field>
              )}
              {user!.role === 'SUPER_ADMIN' && (
                <Field label="Palace">
                  <select className="input" value={palaceId} onChange={(e) => setPalaceId(e.target.value)}>
                    <option value="">All palaces</option>
                    {palaces.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </Field>
              )}
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <button className="btn-outline" disabled={busy} onClick={() => run(async () => setPreview(await api.get(`/reports/${type}`, query)))}><Eye className="size-4" /> Preview</button>
              <button className="btn-primary" disabled={busy} onClick={() => run(() => downloadFile(`/reports/${type}`, { ...query, format: 'pdf' }), 'PDF downloaded')}><FileText className="size-4" /> Download PDF</button>
              <button className="btn-gold" disabled={busy} onClick={() => run(() => downloadFile(`/reports/${type}`, { ...query, format: 'xlsx' }), 'Excel file downloaded')}><FileSpreadsheet className="size-4" /> Download Excel</button>
            </div>
          </section>
          {preview && (
            <section className="card overflow-hidden">
              <div className="border-b border-charcoal-200 px-5 py-3">
                <p className="font-semibold">{preview.title} · {preview.rows.length} rows</p>
                <p className="text-xs text-charcoal-500">{preview.subtitle}</p>
              </div>
              <div className="max-h-[28rem] overflow-auto">
                <table className="w-full min-w-[720px] text-xs">
                  <thead className="sticky top-0 bg-forest-50 text-left uppercase text-forest-800">
                    <tr>{preview.columns.map((c: any) => <th key={c.key} className="px-3 py-2 font-semibold">{c.header}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-charcoal-100">
                    {preview.rows.slice(0, 200).map((r: any, i: number) => (
                      <tr key={i}>{preview.columns.map((c: any) => <td key={c.key} className="max-w-xs truncate px-3 py-2">{String(r[c.key] ?? '')}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
