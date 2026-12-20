import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { BadgeCheck, CalendarDays, FileSearch, MapPin, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { CASE_TYPES, fmtDateTime, fmtLongDateTime } from '../../lib/format';
import { Alert, DetailItem, StatusBadge } from '../../components/ui';

function Shell({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="bg-gradient-to-b from-forest-50 to-ivory px-4 py-12 sm:py-16">
      <div className="mx-auto max-w-3xl">
        <div className="text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-forest-800 text-gold-400">{icon}</span>
          <h1 className="mt-4 text-3xl font-bold text-forest-900 sm:text-4xl">{title}</h1>
          <p className="mx-auto mt-2 max-w-xl text-charcoal-600">{text}</p>
        </div>
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}

export function TrackCase() {
  const [params, setParams] = useSearchParams();
  const [ref, setRef] = useState(params.get('ref') ?? '');
  const [contact, setContact] = useState(params.get('contact') ?? '');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const lookup = async (r: string, c: string) => {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      setResult(await api.get('/public/cases/track', { ref: r, contact: c }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (params.get('ref') && params.get('contact')) void lookup(params.get('ref')!, params.get('contact')!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setParams({ ref, contact }, { replace: true });
    void lookup(ref, contact);
  };

  return (
    <Shell icon={<FileSearch className="size-6" />} title="Track a case" text="Enter your case reference and the phone number or email you used when the case was filed.">
      <form onSubmit={submit} className="card grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-6">
        <label className="block"><span className="label">Case reference</span><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="CSM-ABURASO-2026-000123" required /></label>
        <label className="block"><span className="label">Phone or email</span><input className="input" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="0244 000 000" required /></label>
        <button className="btn-primary" disabled={busy}>{busy ? 'Checking…' : 'Track'}</button>
      </form>
      {error && <div className="mt-6"><Alert>{error}</Alert></div>}
      {result && (
        <div className="card mt-6 overflow-hidden">
          <div className="flex flex-col gap-2 bg-forest-800 px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-sm text-gold-300">{result.reference}</p>
              <h2 className="text-xl font-semibold">{result.title}</h2>
            </div>
            <StatusBadge status={result.status} />
          </div>
          <dl className="grid gap-4 p-5 sm:grid-cols-3">
            <DetailItem label="Type">{CASE_TYPES[result.type]}</DetailItem>
            <DetailItem label="Palace">{result.palace.name}</DetailItem>
            <DetailItem label="Filed">{fmtDateTime(result.createdAt)}</DetailItem>
          </dl>
          {result.nextHearing && (
            <div className="mx-5 mb-5 flex items-start gap-3 rounded-lg border border-gold-300 bg-gold-50 p-4">
              <CalendarDays className="mt-0.5 size-5 text-gold-700" />
              <div className="text-sm">
                <p className="font-semibold text-charcoal-900">Next hearing: {fmtLongDateTime(result.nextHearing.scheduledAt)}</p>
                <p className="flex items-center gap-1 text-charcoal-600"><MapPin className="size-3.5" />{result.nextHearing.location}</p>
              </div>
            </div>
          )}
          <div className="border-t border-charcoal-200 p-5">
            <h3 className="mb-3 font-sans text-sm font-semibold uppercase tracking-wide text-charcoal-500">Progress</h3>
            <ol className="space-y-3 border-l-2 border-gold-300 pl-4">
              {result.timeline.map((t: any, i: number) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[1.4rem] top-1.5 size-2.5 rounded-full bg-gold-500 ring-2 ring-white" />
                  <p className="text-sm text-charcoal-800">{t.description}</p>
                  <p className="text-xs text-charcoal-500">{fmtDateTime(t.createdAt)}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </Shell>
  );
}

export function VerifySummons() {
  const [params, setParams] = useSearchParams();
  const [ref, setRef] = useState(params.get('ref') ?? '');
  const [code, setCode] = useState(params.get('code') ?? '');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const check = async (r: string, c: string) => {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      setResult(await api.get('/public/summons/verify', { ref: r, code: c }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (params.get('ref') && params.get('code')) void check(params.get('ref')!, params.get('code')!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Shell icon={<ShieldCheck className="size-6" />} title="Verify a summons" text="Confirm a summons is genuine using the reference number and verification code printed on it, or scan its QR code.">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setParams({ ref, code }, { replace: true });
          void check(ref, code);
        }}
        className="card grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-6"
      >
        <label className="block"><span className="label">Summons reference</span><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="SUM-ABURASO-2026-000001" required /></label>
        <label className="block"><span className="label">Verification code</span><input className="input font-mono uppercase" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCD2345" required /></label>
        <button className="btn-primary" disabled={busy}>{busy ? 'Checking…' : 'Verify'}</button>
      </form>
      {error && <div className="mt-6"><Alert>{error}</Alert></div>}
      {result && !result.valid && (
        <div className="card mt-6 flex items-start gap-3 border-red-200 bg-red-50 p-5">
          <ShieldAlert className="size-7 shrink-0 text-red-700" />
          <div>
            <h2 className="font-sans text-lg font-semibold text-red-800">Not verified</h2>
            <p className="text-sm text-red-800">{result.message}</p>
          </div>
        </div>
      )}
      {result?.valid && (
        <div className="card mt-6 overflow-hidden border-forest-300">
          <div className="flex items-center gap-3 bg-forest-50 px-5 py-4">
            <BadgeCheck className="size-8 text-forest-700" />
            <div>
              <h2 className="font-sans text-lg font-semibold text-forest-900">Genuine summons</h2>
              <p className="text-sm text-forest-800">Officially issued by {result.palace.name}</p>
            </div>
            <div className="ml-auto"><StatusBadge status={result.status} /></div>
          </div>
          <dl className="grid gap-4 p-5 sm:grid-cols-2">
            <DetailItem label="Reference"><span className="font-mono">{result.reference}</span></DetailItem>
            <DetailItem label="Summoned person">{result.recipientName}</DetailItem>
            <DetailItem label="Hearing date">{fmtLongDateTime(result.hearingDate)}</DetailItem>
            <DetailItem label="Location">{result.location}</DetailItem>
            <DetailItem label="Issued">{fmtDateTime(result.issuedAt)}</DetailItem>
            <DetailItem label="Issued by">{result.issuedBy}</DetailItem>
          </dl>
        </div>
      )}
    </Shell>
  );
}
