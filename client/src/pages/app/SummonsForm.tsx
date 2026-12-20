import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Crown, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { usePalaces } from '../../lib/usePalaces';
import { toLocalInput } from '../../lib/format';
import { Alert, Field, PageHeader, PageLoader } from '../../components/ui';

export default function SummonsForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const [params] = useSearchParams();
  const caseId = params.get('caseId');
  const { user, can } = useAuth();
  const palaces = usePalaces();
  const nav = useNavigate();
  const [f, setF] = useState({ palaceId: user!.palaceId ?? '', recipientName: '', recipientPhone: '', recipientEmail: '', recipientAddress: '', reason: '', hearingDate: '', location: '' });
  const [caseRef, setCaseRef] = useState<string | null>(null);
  const [issueNow, setIssueNow] = useState(false);
  const [loading, setLoading] = useState(editing || Boolean(caseId));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (editing) {
      api.get(`/summons/${id}`).then((s) => {
        setF({ palaceId: s.palaceId, recipientName: s.recipientName, recipientPhone: s.recipientPhone ?? '', recipientEmail: s.recipientEmail ?? '', recipientAddress: s.recipientAddress ?? '', reason: s.reason, hearingDate: toLocalInput(new Date(s.hearingDate)), location: s.location });
        setCaseRef(s.case?.reference ?? null);
      }).catch((e) => setError(e.message)).finally(() => setLoading(false));
    } else if (caseId) {
      Promise.all([api.get(`/cases/${caseId}`), api.get('/public/settings')]).then(([c, settings]) => {
        const nextHearing = c.hearings.find((h: any) => ['SCHEDULED', 'RESCHEDULED'].includes(h.status) && new Date(h.scheduledAt) > new Date());
        setCaseRef(c.reference);
        setF((x) => ({
          ...x,
          palaceId: c.palaceId,
          recipientName: c.respondentName ?? '',
          recipientPhone: c.respondentPhone ?? '',
          recipientEmail: c.respondentEmail ?? '',
          recipientAddress: c.respondentAddress ?? '',
          reason: `To answer to a ${c.type.replace(/_/g, ' ').toLowerCase()} brought by ${c.complainantName} concerning: ${c.title} (Case ${c.reference}).`,
          hearingDate: nextHearing ? toLocalInput(new Date(nextHearing.scheduledAt)) : '',
          location: nextHearing?.location ?? `${c.palace.name}, ${settings.defaultHearingLocation}`,
        }));
      }).catch((e) => setError(e.message)).finally(() => setLoading(false));
    }
  }, [id, caseId, editing]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = { ...f, hearingDate: new Date(f.hearingDate).toISOString() };
      const s = editing
        ? await api.patch(`/summons/${id}`, body)
        : await api.post('/summons', { ...body, caseId: caseId ?? null, palaceId: user!.role === 'SUPER_ADMIN' ? f.palaceId : undefined, issueNow });
      nav(`/app/summons/${s.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PageLoader />;
  return (
    <>
      <PageHeader title={editing ? 'Edit draft summons' : 'Prepare a summons'} subtitle={caseRef ? `For case ${caseRef}` : 'A summons must be approved by the chief or a delegated officer before it is issued.'} />
      <form onSubmit={submit} className="space-y-6">
        {error && <Alert>{error}</Alert>}
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 font-sans text-base font-semibold text-forest-900">Person being summoned</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {user!.role === 'SUPER_ADMIN' && !caseId && !editing && (
              <div className="sm:col-span-2">
                <Field label="Palace" required>
                  <select className="input" value={f.palaceId} onChange={set('palaceId')} required>
                    <option value="">Select palace…</option>
                    {palaces.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </Field>
              </div>
            )}
            <Field label="Full name" required><input className="input" value={f.recipientName} onChange={set('recipientName')} required minLength={2} /></Field>
            <Field label="Phone number" hint="Used for SMS and WhatsApp delivery"><input className="input" type="tel" value={f.recipientPhone} onChange={set('recipientPhone')} /></Field>
            <Field label="Email address"><input className="input" type="email" value={f.recipientEmail} onChange={set('recipientEmail')} /></Field>
            <Field label="Address / house number"><input className="input" value={f.recipientAddress} onChange={set('recipientAddress')} /></Field>
          </div>
          <p className="mt-3 text-xs text-charcoal-500">Provide at least one contact method. If the person has an account with the same phone or email, the summons appears in their dashboard.</p>
        </section>
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 font-sans text-base font-semibold text-forest-900">Summons details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Reason for the summons" required><textarea className="input min-h-28" value={f.reason} onChange={set('reason')} required minLength={10} maxLength={3000} /></Field>
            </div>
            <Field label="Hearing date and time" required><input className="input" type="datetime-local" value={f.hearingDate} min={toLocalInput(new Date())} onChange={set('hearingDate')} required /></Field>
            <Field label="Location" required><input className="input" value={f.location} onChange={set('location')} required /></Field>
          </div>
        </section>
        {!editing && can('SUMMONS_ISSUE') && (
          <label className="card flex cursor-pointer items-start gap-3 border-gold-300 bg-gold-50 p-4">
            <input type="checkbox" className="mt-1 size-4 accent-forest-700" checked={issueNow} onChange={(e) => setIssueNow(e.target.checked)} />
            <span className="text-sm">
              <span className="flex items-center gap-1.5 font-semibold text-gold-900"><Crown className="size-4" /> Approve and issue immediately</span>
              <span className="block text-charcoal-600">You hold summons-issuing authority. The recipient is notified at once by SMS, email and WhatsApp.</span>
            </span>
          </label>
        )}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" className="btn-outline" onClick={() => nav(-1)}>Cancel</button>
          <button className="btn-primary px-6" disabled={busy}><Save className="size-4" /> {busy ? 'Saving…' : editing ? 'Save changes' : issueNow ? 'Issue summons' : 'Submit for approval'}</button>
        </div>
      </form>
    </>
  );
}
