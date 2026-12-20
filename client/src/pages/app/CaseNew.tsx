import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { CheckCircle2, Paperclip, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { usePalaces } from '../../lib/usePalaces';
import { CASE_TYPES, PRIORITIES, humanize } from '../../lib/format';
import { Alert, Field, PageHeader } from '../../components/ui';

export default function CaseNew() {
  const { user, isOfficial } = useAuth();
  const palaces = usePalaces();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [f, setF] = useState({
    palaceId: user!.palaceId ?? '',
    type: params.get('type') && CASE_TYPES[params.get('type')!] ? params.get('type')! : 'COMPLAINT',
    title: '',
    description: '',
    location: '',
    incidentDate: '',
    priority: 'NORMAL',
    isConfidential: false,
    respondentName: '',
    respondentPhone: '',
    respondentEmail: '',
    respondentAddress: '',
    complainantName: '',
    complainantPhone: '',
    complainantEmail: '',
  });
  const [files, setFiles] = useState<FileList | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; reference: string } | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const isSummonsRequest = f.type === 'SUMMONS_REQUEST';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body: Record<string, unknown> = { ...f, incidentDate: f.incidentDate || null };
      if (!isOfficial) ['complainantName', 'complainantPhone', 'complainantEmail', 'priority'].forEach((k) => delete body[k]);
      const c = await api.post('/cases', body);
      if (files?.length) {
        const form = new FormData();
        Array.from(files).slice(0, 5).forEach((file) => form.append('files', file));
        form.append('caseId', c.id);
        form.append('category', 'EVIDENCE');
        await api.upload('/documents', form).catch((err) => setError(`Case submitted, but upload failed: ${err.message}`));
      }
      setDone({ id: c.id, reference: c.reference });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="card mx-auto max-w-xl p-8 text-center">
        <CheckCircle2 className="mx-auto size-14 text-forest-600" />
        <h1 className="mt-4 text-2xl font-bold text-forest-900">{isOfficial ? 'Case registered' : 'Your matter has been submitted'}</h1>
        <p className="mt-2 text-charcoal-600">Keep this reference number to track progress:</p>
        <p className="mt-3 inline-block rounded-lg bg-gold-100 px-4 py-2 font-mono text-lg font-bold text-gold-900">{done.reference}</p>
        {error && <div className="mt-4 text-left"><Alert>{error}</Alert></div>}
        <p className="mt-4 text-sm text-charcoal-500">You will be notified by SMS, email and in the app as the palace acts on it.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button className="btn-primary" onClick={() => nav(`/app/cases/${done.id}`)}>View case</button>
          <button className="btn-outline" onClick={() => nav('/app/cases')}>All cases</button>
        </div>
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title={isOfficial ? 'Register a case' : isSummonsRequest ? 'Request a summons' : 'Submit a matter to the palace'}
        subtitle={isOfficial ? 'Record a walk-in complaint or petition on behalf of a community member' : 'Provide as much detail as possible. Your submission is confidential.'}
      />
      <form onSubmit={submit} className="space-y-6">
        {error && <Alert>{error}</Alert>}
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 font-sans text-base font-semibold text-forest-900">The matter</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Palace" required>
              <select className="input" value={f.palaceId} onChange={set('palaceId')} required disabled={user!.role === 'CHIEF' || user!.role === 'PALACE_STAFF'}>
                <option value="">Select the palace…</option>
                {palaces.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.traditionalArea}</option>)}
              </select>
            </Field>
            <Field label="Type of matter" required>
              <select className="input" value={f.type} onChange={set('type')}>
                {Object.entries(CASE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Title" required hint="A short summary, e.g. “Boundary encroachment on family land at Kokoben”">
                <input className="input" value={f.title} onChange={set('title')} required minLength={5} maxLength={160} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label={isSummonsRequest ? 'Why should this person be summoned?' : 'Describe the matter'} required hint="At least 20 characters. Include what happened, when, and who was involved.">
                <textarea className="input min-h-36" value={f.description} onChange={set('description')} required minLength={20} maxLength={5000} />
              </Field>
            </div>
            <Field label="Location of incident"><input className="input" value={f.location} onChange={set('location')} maxLength={200} /></Field>
            <Field label="Date of incident"><input className="input" type="date" value={f.incidentDate} onChange={set('incidentDate')} max={new Date().toISOString().slice(0, 10)} /></Field>
            {isOfficial && (
              <Field label="Priority">
                <select className="input" value={f.priority} onChange={set('priority')}>
                  {PRIORITIES.map((p) => <option key={p} value={p}>{humanize(p)}</option>)}
                </select>
              </Field>
            )}
            <label className="flex items-start gap-3 rounded-lg border border-charcoal-200 p-3 sm:col-span-2">
              <input type="checkbox" className="mt-1 size-4 accent-forest-700" checked={f.isConfidential} onChange={(e) => setF({ ...f, isConfidential: e.target.checked })} />
              <span className="text-sm">
                <span className="font-medium">Mark as confidential</span>
                <span className="block text-charcoal-500">Only the chief and officers assigned to the case will be able to see it.</span>
              </span>
            </label>
          </div>
        </section>

        {isOfficial && (
          <section className="card p-5 sm:p-6">
            <h2 className="mb-4 font-sans text-base font-semibold text-forest-900">Complainant</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Full name" required><input className="input" value={f.complainantName} onChange={set('complainantName')} required /></Field>
              <Field label="Phone"><input className="input" type="tel" value={f.complainantPhone} onChange={set('complainantPhone')} /></Field>
              <Field label="Email" hint="Links the case to their account if registered"><input className="input" type="email" value={f.complainantEmail} onChange={set('complainantEmail')} /></Field>
            </div>
          </section>
        )}

        <section className="card p-5 sm:p-6">
          <h2 className="mb-1 font-sans text-base font-semibold text-forest-900">{isSummonsRequest ? 'Person to be summoned' : 'Other party (respondent)'}</h2>
          <p className="mb-4 text-sm text-charcoal-500">{isSummonsRequest ? 'Contact details help the palace deliver the summons.' : 'Optional: who the complaint is against, if applicable.'}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required={isSummonsRequest}><input className="input" value={f.respondentName} onChange={set('respondentName')} required={isSummonsRequest} /></Field>
            <Field label="Phone"><input className="input" type="tel" value={f.respondentPhone} onChange={set('respondentPhone')} /></Field>
            <Field label="Email"><input className="input" type="email" value={f.respondentEmail} onChange={set('respondentEmail')} /></Field>
            <Field label="Address / house number"><input className="input" value={f.respondentAddress} onChange={set('respondentAddress')} /></Field>
          </div>
        </section>

        <section className="card p-5 sm:p-6">
          <h2 className="mb-1 font-sans text-base font-semibold text-forest-900">Evidence & supporting documents</h2>
          <p className="mb-4 text-sm text-charcoal-500">Optional. Up to 5 files: photos, PDFs, Word documents, audio or video (max 10 MB each).</p>
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-charcoal-300 px-4 py-8 text-center text-sm text-charcoal-600 hover:border-forest-600 hover:bg-forest-50">
            <Paperclip className="size-6 text-forest-700" />
            {files?.length ? Array.from(files).map((x) => x.name).join(', ') : 'Tap to choose files'}
            <input type="file" multiple className="sr-only" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.mp3,.m4a,.mp4,.txt" onChange={(e) => setFiles(e.target.files)} />
          </label>
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" className="btn-outline" onClick={() => nav(-1)}>Cancel</button>
          <button className="btn-primary px-6" disabled={busy}><Send className="size-4" /> {busy ? 'Submitting…' : isOfficial ? 'Register case' : 'Submit to the palace'}</button>
        </div>
      </form>
    </>
  );
}
