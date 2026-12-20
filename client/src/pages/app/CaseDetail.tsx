import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, CalendarPlus, Lock, MapPin, MessageSquareReply, RefreshCcw, ScrollText, UserPlus, Workflow, ClipboardCheck, PenLine } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { CASE_TYPES, fmtDate, fmtDateTime, fmtLongDateTime, humanize, toLocalInput } from '../../lib/format';
import { Alert, Badge, DetailItem, EmptyState, Field, Modal, PageLoader, StatusBadge, Tabs, useAction } from '../../components/ui';
import { DocumentList, Timeline } from '../../components/DocumentList';

type TabId = 'overview' | 'statements' | 'documents' | 'hearings' | 'summons' | 'history';

export default function CaseDetail() {
  const { id } = useParams();
  const { user, isOfficial, can } = useAuth();
  const { data: c, error, loading, reload } = useApi<any>(`/cases/${id}`);
  const [tab, setTab] = useState<TabId>('overview');
  const [modal, setModal] = useState<null | 'status' | 'assign' | 'respond' | 'statement' | 'hearing' | { reschedule: any } | { outcome: any }>(null);
  const { busy, run } = useAction();

  if (loading && !c) return <PageLoader />;
  if (error) return <Alert>{error}</Alert>;
  if (!c) return null;

  const close = () => setModal(null);
  const done = () => {
    close();
    void reload();
  };
  const active = !['CLOSED', 'REJECTED'].includes(c.status);
  const isComplainant = c.complainantId === user!.id;

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    ...(isOfficial ? [{ id: 'statements' as TabId, label: 'Statements', count: c.statements.length }] : []),
    { id: 'documents', label: 'Documents', count: c.documents.length },
    { id: 'hearings', label: 'Hearings', count: c.hearings.length },
    { id: 'summons', label: 'Summons', count: c.summons.length },
    { id: 'history', label: 'History' },
  ];

  return (
    <>
      <Link to="/app/cases" className="mb-4 inline-flex items-center gap-1 text-sm text-charcoal-600 hover:text-forest-700"><ArrowLeft className="size-4" /> Back to cases</Link>

      <div className="card mb-6 overflow-hidden">
        <div className="bg-forest-800 px-5 py-5 text-white sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm text-gold-300">{c.reference}</span>
            <StatusBadge status={c.status} />
            {isOfficial && c.priority !== 'NORMAL' && <StatusBadge status={c.priority} />}
            {c.isConfidential && <Badge tone="purple"><Lock className="size-3" /> Confidential</Badge>}
          </div>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{c.title}</h1>
          <p className="mt-1 text-sm text-forest-100">{CASE_TYPES[c.type]} · {c.palace.name} · Filed {fmtDate(c.createdAt)}</p>
        </div>
        {isOfficial && (
          <div className="flex flex-wrap gap-2 border-t border-charcoal-200 bg-charcoal-50 px-5 py-3 sm:px-6">
            {c.allowedTransitions.length > 0 && can('CASE_MANAGE') && <button className="btn-primary btn-sm" onClick={() => setModal('status')}><Workflow className="size-4" /> Update status</button>}
            {can('CASE_ASSIGN') && active && <button className="btn-outline btn-sm" onClick={() => setModal('assign')}><UserPlus className="size-4" /> {c.assignedTo ? 'Reassign' : 'Assign'}</button>}
            {can('HEARING_MANAGE') && ['ACCEPTED', 'HEARING_SCHEDULED', 'IN_MEDIATION'].includes(c.status) && <button className="btn-outline btn-sm" onClick={() => setModal('hearing')}><CalendarPlus className="size-4" /> Schedule hearing</button>}
            {can('SUMMONS_PREPARE') && active && <Link to={`/app/summons/new?caseId=${c.id}`} className="btn-outline btn-sm"><ScrollText className="size-4" /> Prepare summons</Link>}
            {can('CASE_MANAGE') && <button className="btn-outline btn-sm" onClick={() => setModal('statement')}><PenLine className="size-4" /> Record statement</button>}
            <button className="btn-outline btn-sm" onClick={() => setModal('respond')}><MessageSquareReply className="size-4" /> Send official response</button>
          </div>
        )}
      </div>

      {c.decisionNote && (
        <div className="mb-6"><Alert kind={c.status === 'REJECTED' ? 'error' : 'info'}><strong>Palace decision:</strong> {c.decisionNote}</Alert></div>
      )}

      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <div className="mt-6">
        {tab === 'overview' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <section className="card p-5 lg:col-span-2">
              <h2 className="mb-3 font-sans text-sm font-semibold uppercase tracking-wide text-charcoal-500">Description</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed text-charcoal-800">{c.description}</p>
              <dl className="mt-6 grid gap-4 border-t border-charcoal-100 pt-5 sm:grid-cols-2">
                <DetailItem label="Location">{c.location}</DetailItem>
                <DetailItem label="Date of incident">{fmtDate(c.incidentDate)}</DetailItem>
                <DetailItem label="Last updated">{fmtDateTime(c.updatedAt)}</DetailItem>
                {c.resolvedAt && <DetailItem label="Resolved">{fmtDate(c.resolvedAt)}</DetailItem>}
              </dl>
            </section>
            <div className="space-y-6">
              <section className="card p-5">
                <h2 className="mb-3 font-sans text-sm font-semibold uppercase tracking-wide text-charcoal-500">Parties</h2>
                <dl className="space-y-4">
                  <DetailItem label="Complainant">
                    {c.complainantName}
                    {isOfficial && <span className="block text-xs text-charcoal-500">{[c.complainantPhone, c.complainantEmail].filter(Boolean).join(' · ')}</span>}
                  </DetailItem>
                  <DetailItem label="Respondent">
                    {c.respondentName}
                    {(c.respondentPhone || c.respondentEmail || c.respondentAddress) && (
                      <span className="block text-xs text-charcoal-500">{[c.respondentPhone, c.respondentEmail, c.respondentAddress].filter(Boolean).join(' · ')}</span>
                    )}
                  </DetailItem>
                </dl>
              </section>
              {isOfficial && (
                <section className="card p-5">
                  <h2 className="mb-3 font-sans text-sm font-semibold uppercase tracking-wide text-charcoal-500">Handling</h2>
                  <dl className="space-y-4">
                    <DetailItem label="Assigned to">{c.assignedTo ? `${c.assignedTo.firstName} ${c.assignedTo.lastName}${c.assignedTo.staffTitle ? `, ${c.assignedTo.staffTitle}` : ''}` : 'Not assigned'}</DetailItem>
                    <DetailItem label="Recorded by">{c.createdBy ? `${c.createdBy.firstName} ${c.createdBy.lastName}` : '—'}</DetailItem>
                  </dl>
                </section>
              )}
            </div>
          </div>
        )}

        {tab === 'statements' && (
          <div className="space-y-4">
            {c.statements.length === 0 ? (
              <div className="card"><EmptyState title="No statements recorded" action={can('CASE_MANAGE') && <button className="btn-primary" onClick={() => setModal('statement')}>Record a statement</button>} /></div>
            ) : (
              c.statements.map((s: any) => (
                <article key={s.id} className="card p-5">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{s.partyName}</span>
                    <Badge tone="gold">{humanize(s.partyRole)}</Badge>
                    <span className="ml-auto text-xs text-charcoal-500">Recorded by {s.recordedBy.firstName} {s.recordedBy.lastName} · {fmtDateTime(s.createdAt)}</span>
                  </div>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-charcoal-800">{s.content}</p>
                </article>
              ))
            )}
            <p className="flex items-center gap-1.5 text-xs text-charcoal-500"><Lock className="size-3" /> Statements are encrypted at rest and visible only to palace officials.</p>
          </div>
        )}

        {tab === 'documents' && (
          <div className="card p-5">
            <DocumentList docs={c.documents} target={{ caseId: c.id }} canUpload={(isComplainant && c.status !== 'CLOSED') || can('CASE_MANAGE') || can('CASE_REGISTER')} onChange={reload} />
          </div>
        )}

        {tab === 'hearings' && (
          <div className="space-y-4">
            {c.hearings.length === 0 ? (
              <div className="card"><EmptyState title="No hearings scheduled" /></div>
            ) : (
              c.hearings.map((h: any) => (
                <article key={h.id} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-charcoal-900">{fmtLongDateTime(h.scheduledAt)}</p>
                      <p className="flex items-center gap-1 text-sm text-charcoal-600"><MapPin className="size-3.5" />{h.location}</p>
                      {h.previousScheduledAt && <p className="mt-1 text-xs text-purple-700">Moved from {fmtDateTime(h.previousScheduledAt)}: {h.rescheduleReason}</p>}
                    </div>
                    <StatusBadge status={h.status} />
                  </div>
                  {h.outcome && <p className="mt-3 rounded-lg bg-forest-50 p-3 text-sm"><strong>Outcome:</strong> {h.outcome}</p>}
                  {h.outcomeNotes && <p className="mt-2 rounded-lg bg-charcoal-50 p-3 text-sm text-charcoal-700"><Lock className="mr-1 inline size-3" /><strong>Confidential notes:</strong> {h.outcomeNotes}</p>}
                  {can('HEARING_MANAGE') && ['SCHEDULED', 'RESCHEDULED', 'ADJOURNED'].includes(h.status) && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button className="btn-outline btn-sm" onClick={() => setModal({ reschedule: h })}><RefreshCcw className="size-4" /> Reschedule</button>
                      <button className="btn-primary btn-sm" onClick={() => setModal({ outcome: h })}><ClipboardCheck className="size-4" /> Record outcome</button>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        )}

        {tab === 'summons' && (
          <div className="card">
            {c.summons.length === 0 ? (
              <EmptyState title="No summons for this case" action={can('SUMMONS_PREPARE') && active && <Link to={`/app/summons/new?caseId=${c.id}`} className="btn-primary">Prepare a summons</Link>} />
            ) : (
              <ul className="divide-y divide-charcoal-100">
                {c.summons.map((s: any) => (
                  <li key={s.id}>
                    <Link to={`/app/summons/${s.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-charcoal-50">
                      <span className="font-mono text-xs font-semibold text-forest-700">{s.reference}</span>
                      <span className="text-sm">{s.recipientName}</span>
                      <span className="text-xs text-charcoal-500">{fmtDateTime(s.hearingDate)}</span>
                      <span className="ml-auto"><StatusBadge status={s.status} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {tab === 'history' && <div className="card p-5 sm:p-6"><Timeline items={c.activity} /></div>}
      </div>

      {/* ───── Modals ───── */}
      <StatusModal open={modal === 'status'} c={c} onClose={close} onDone={done} />
      <AssignModal open={modal === 'assign'} c={c} onClose={close} onDone={done} />

      <Modal open={modal === 'respond'} onClose={close} title="Send an official response">
        <SimpleForm
          busy={busy}
          fields={[{ name: 'message', label: 'Message to the complainant', textarea: true, required: true }]}
          submitLabel="Send response"
          note="The complainant is notified by SMS, email and in the app. The response is recorded in the case history."
          onSubmit={async (v) => (await run(() => api.post(`/cases/${c.id}/respond`, v), 'Response sent')) && done()}
        />
      </Modal>

      <Modal open={modal === 'statement'} onClose={close} title="Record a statement">
        <SimpleForm
          busy={busy}
          fields={[
            { name: 'partyName', label: 'Name of party', required: true },
            { name: 'partyRole', label: 'Role', options: ['COMPLAINANT', 'RESPONDENT', 'WITNESS', 'ELDER', 'OTHER'], required: true },
            { name: 'content', label: 'Statement', textarea: true, required: true },
          ]}
          submitLabel="Save statement"
          note="Statements are encrypted and visible only to palace officials."
          onSubmit={async (v) => (await run(() => api.post(`/cases/${c.id}/statements`, v), 'Statement recorded')) && done()}
        />
      </Modal>

      <Modal open={modal === 'hearing'} onClose={close} title="Schedule a hearing">
        <SimpleForm
          busy={busy}
          fields={[
            { name: 'scheduledAt', label: 'Date and time', type: 'datetime-local', required: true, min: toLocalInput(new Date()) },
            { name: 'location', label: 'Location', required: true, initial: `${c.palace.name} Courtyard` },
          ]}
          submitLabel="Schedule hearing"
          note="Both parties will be notified."
          onSubmit={async (v) => (await run(() => api.post('/hearings', { caseId: c.id, location: v.location, scheduledAt: new Date(v.scheduledAt).toISOString() }), 'Hearing scheduled')) && done()}
        />
      </Modal>

      {modal && typeof modal === 'object' && 'reschedule' in modal && (
        <Modal open onClose={close} title="Reschedule hearing">
          <SimpleForm
            busy={busy}
            fields={[
              { name: 'scheduledAt', label: 'New date and time', type: 'datetime-local', required: true, min: toLocalInput(new Date()) },
              { name: 'location', label: 'Location', initial: modal.reschedule.location },
              { name: 'reason', label: 'Reason for rescheduling', required: true },
            ]}
            submitLabel="Reschedule"
            onSubmit={async (v) => (await run(() => api.post(`/hearings/${modal.reschedule.id}/reschedule`, { ...v, scheduledAt: new Date(v.scheduledAt).toISOString() }), 'Hearing rescheduled')) && done()}
          />
        </Modal>
      )}

      {modal && typeof modal === 'object' && 'outcome' in modal && (
        <Modal open onClose={close} title="Record hearing outcome">
          <SimpleForm
            busy={busy}
            fields={[
              { name: 'status', label: 'Hearing result', options: ['HELD', 'ADJOURNED', 'CANCELLED'], required: true },
              { name: 'outcome', label: 'Outcome summary (shared with the parties)', textarea: true, required: true },
              { name: 'notes', label: 'Confidential notes (officials only, encrypted)', textarea: true },
              { name: 'caseStatus', label: 'Update case status', options: ['', 'IN_MEDIATION', 'RESOLVED', 'ACCEPTED'] },
            ]}
            submitLabel="Save outcome"
            onSubmit={async (v) => (await run(() => api.post(`/hearings/${modal.outcome.id}/outcome`, { ...v, caseStatus: v.caseStatus || undefined }), 'Outcome recorded')) && done()}
          />
        </Modal>
      )}
    </>
  );
}

// ───── Reusable small form for modals ─────
type FieldDef = { name: string; label: string; textarea?: boolean; required?: boolean; options?: string[]; type?: string; initial?: string; min?: string };
export function SimpleForm({ fields, submitLabel, onSubmit, busy, note }: { fields: FieldDef[]; submitLabel: string; onSubmit: (v: Record<string, string>) => void; busy: boolean; note?: string }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.name, f.initial ?? (f.options?.[0] ?? '')])));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(v);
      }}
    >
      {fields.map((f) => (
        <Field key={f.name} label={f.label} required={f.required}>
          {f.options ? (
            <select className="input" value={v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.value })} required={f.required}>
              {f.options.map((o) => <option key={o} value={o}>{o ? humanize(o) : 'No change'}</option>)}
            </select>
          ) : f.textarea ? (
            <textarea className="input min-h-28" value={v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.value })} required={f.required} />
          ) : (
            <input className="input" type={f.type ?? 'text'} min={f.min} value={v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.value })} required={f.required} />
          )}
        </Field>
      ))}
      {note && <p className="text-xs text-charcoal-500">{note}</p>}
      <div className="flex justify-end">
        <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
      </div>
    </form>
  );
}

function StatusModal({ open, c, onClose, onDone }: { open: boolean; c: any; onClose: () => void; onDone: () => void }) {
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const { busy, run } = useAction();
  const decisionLabels: Record<string, string> = { ACCEPTED: 'Approve: accept the case', REJECTED: 'Reject the request', CLOSED: 'Close the case', UNDER_REVIEW: 'Mark as under review' };
  return (
    <Modal open={open} onClose={onClose} title="Update case status">
      <div className="space-y-4">
        <p className="text-sm text-charcoal-600">Current status: <StatusBadge status={c.status} /></p>
        <div className="grid gap-2">
          {c.allowedTransitions.map((s: string) => (
            <label key={s} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm ${status === s ? 'border-forest-600 bg-forest-50' : 'border-charcoal-200'}`}>
              <input type="radio" name="status" value={s} checked={status === s} onChange={() => setStatus(s)} className="accent-forest-700" />
              <StatusBadge status={s} />
              <span className="text-charcoal-600">{decisionLabels[s] ?? ''}</span>
            </label>
          ))}
        </div>
        <Field label="Note to the complainant" hint="Optional for most changes; recommended when rejecting or closing">
          <textarea className="input min-h-24" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="flex justify-end">
          <button className="btn-primary" disabled={!status || busy} onClick={async () => (await run(() => api.post(`/cases/${c.id}/status`, { status, note }), 'Status updated')) && onDone()}>
            {busy ? 'Saving…' : 'Update status'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function AssignModal({ open, c, onClose, onDone }: { open: boolean; c: any; onClose: () => void; onDone: () => void }) {
  const { data } = useApi<any[]>(open ? `/cases/${c.id}/assignees` : null);
  const [selected, setSelected] = useState<string>(c.assignedToId ?? '');
  const { busy, run } = useAction();
  return (
    <Modal open={open} onClose={onClose} title="Assign case">
      <div className="space-y-2">
        {data?.map((u) => (
          <label key={u.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm ${selected === u.id ? 'border-forest-600 bg-forest-50' : 'border-charcoal-200'}`}>
            <input type="radio" checked={selected === u.id} onChange={() => setSelected(u.id)} className="accent-forest-700" />
            <span className="flex-1">
              <span className="font-medium">{u.firstName} {u.lastName}</span>
              <span className="block text-xs text-charcoal-500">{u.staffTitle ?? humanize(u.role)}</span>
            </span>
            <span className="text-xs text-charcoal-500">{u.openCases} open</span>
          </label>
        ))}
      </div>
      <div className="mt-4 flex justify-between">
        {c.assignedToId ? <button className="btn-ghost text-red-700" onClick={async () => (await run(() => api.post(`/cases/${c.id}/assign`, { assignedToId: null }), 'Assignment removed')) && onDone()}>Unassign</button> : <span />}
        <button className="btn-primary" disabled={!selected || busy} onClick={async () => (await run(() => api.post(`/cases/${c.id}/assign`, { assignedToId: selected }), 'Case assigned')) && onDone()}>
          Assign
        </button>
      </div>
    </Modal>
  );
}
