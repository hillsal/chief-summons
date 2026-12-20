import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, CalendarClock, CheckCheck, Crown, Download, Lock, MapPin, MessageSquare, Pencil, Printer, ShieldCheck, Truck, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api, downloadFile } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { fmtDateTime, fmtLongDateTime, humanize, toLocalInput } from '../../lib/format';
import { Alert, DetailItem, Modal, PageLoader, StatusBadge, useAction } from '../../components/ui';
import { DocumentList, Timeline } from '../../components/DocumentList';
import { SimpleForm } from './CaseDetail';

const STEPS = ['PENDING', 'ISSUED', 'DELIVERED', 'ACKNOWLEDGED', 'CLOSED'];

function Progress({ status }: { status: string }) {
  const idx = status === 'RESCHEDULED' ? 2 : STEPS.indexOf(status);
  return (
    <ol className="flex items-center gap-1 sm:gap-2" aria-label="Summons progress">
      {STEPS.map((s, i) => (
        <li key={s} className="flex flex-1 flex-col items-center gap-1">
          <span className={`h-1.5 w-full rounded-full ${i <= idx ? 'bg-gold-500' : 'bg-forest-700'}`} />
          <span className={`text-[10px] uppercase tracking-wide sm:text-xs ${i <= idx ? 'text-gold-300' : 'text-forest-300'}`}>{humanize(s === 'PENDING' ? 'PREPARED' : s)}</span>
        </li>
      ))}
    </ol>
  );
}

export default function SummonsDetail() {
  const { id } = useParams();
  const { isOfficial, user } = useAuth();
  const { data: s, error, loading, reload } = useApi<any>(`/summons/${id}`);
  const [modal, setModal] = useState<null | 'reject' | 'deliver' | 'ack' | 'respond' | 'reschedule' | 'close'>(null);
  const { busy, run } = useAction();

  if (loading && !s) return <PageLoader />;
  if (error) return <Alert>{error}</Alert>;
  if (!s) return null;

  const done = () => {
    setModal(null);
    void reload();
  };
  const act = (path: string, body: unknown, msg: string) => async () => (await run(() => api.post(`/summons/${s.id}/${path}`, body), msg)) && done();
  const isRecipient = s.recipientUserId === user!.id;

  return (
    <>
      <Link to="/app/summons" className="mb-4 inline-flex items-center gap-1 text-sm text-charcoal-600 hover:text-forest-700"><ArrowLeft className="size-4" /> Back to summons</Link>

      {isRecipient && s.can.acknowledge && (
        <div className="mb-4 rounded-xl border-2 border-gold-400 bg-gold-50 p-4 sm:flex sm:items-center sm:gap-4">
          <div className="flex-1">
            <p className="font-semibold text-gold-900">Please acknowledge this summons</p>
            <p className="text-sm text-charcoal-700">Confirm that you have received it and will appear on {fmtLongDateTime(s.hearingDate)}.</p>
          </div>
          <button className="btn-primary mt-3 w-full sm:mt-0 sm:w-auto" onClick={() => setModal('ack')}><CheckCheck className="size-4" /> Acknowledge receipt</button>
        </div>
      )}

      <div className="card mb-6 overflow-hidden">
        <div className="bg-forest-800 px-5 py-5 text-white sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm text-gold-300">{s.reference}</span>
            <StatusBadge status={s.status} />
          </div>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Official summons: {s.recipientName}</h1>
          <p className="mt-1 text-sm text-forest-100">{s.palace.name}{s.case?.reference ? ` · Case ${s.case.reference}` : ''}</p>
          <div className="mt-5"><Progress status={s.status} /></div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-charcoal-200 bg-charcoal-50 px-5 py-3 sm:px-6">
          {s.can.issue && <button className="btn-gold btn-sm" disabled={busy} onClick={() => confirm('Approve and issue this summons? The recipient will be notified immediately.') && act('issue', {}, 'Summons issued')()}><Crown className="size-4" /> Approve & issue</button>}
          {s.can.issue && <button className="btn-outline btn-sm text-red-700" onClick={() => setModal('reject')}><XCircle className="size-4" /> Reject</button>}
          {s.can.edit && <Link to={`/app/summons/${s.id}/edit`} className="btn-outline btn-sm"><Pencil className="size-4" /> Edit draft</Link>}
          {s.can.deliver && <button className="btn-outline btn-sm" onClick={() => setModal('deliver')}><Truck className="size-4" /> Mark delivered</button>}
          {s.can.acknowledge && !isRecipient && <button className="btn-outline btn-sm" onClick={() => setModal('ack')}><CheckCheck className="size-4" /> Record acknowledgement</button>}
          {s.can.respond && <button className="btn-outline btn-sm" onClick={() => setModal('respond')}><MessageSquare className="size-4" /> Respond to the palace</button>}
          {s.can.reschedule && <button className="btn-outline btn-sm" onClick={() => setModal('reschedule')}><CalendarClock className="size-4" /> Reschedule</button>}
          {s.can.close && <button className="btn-outline btn-sm" onClick={() => setModal('close')}><Lock className="size-4" /> Close</button>}
          <span className="flex-1" />
          <button className="btn-outline btn-sm" onClick={() => run(() => downloadFile(`/summons/${s.id}/pdf`, {}, { open: true }))}><Printer className="size-4" /> View / print</button>
          <button className="btn-outline btn-sm" onClick={() => run(() => downloadFile(`/summons/${s.id}/pdf`, { download: 1 }))}><Download className="size-4" /> PDF</button>
        </div>
      </div>

      {s.status === 'PENDING' && isOfficial && (
        <div className="mb-6"><Alert kind="info">This summons is a draft awaiting approval. Only the chief or an officer with delegated summons-issuing authority can issue it.</Alert></div>
      )}
      {s.closingNote && <div className="mb-6"><Alert kind="info"><strong>Closed:</strong> {s.closingNote}</Alert></div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card p-5 sm:p-6">
            <h2 className="mb-3 font-sans text-sm font-semibold uppercase tracking-wide text-charcoal-500">You are summoned to appear</h2>
            <div className="grid gap-4 rounded-xl border border-forest-200 bg-forest-50 p-4 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <CalendarClock className="mt-0.5 size-5 text-forest-700" />
                <div>
                  <p className="text-xs uppercase text-charcoal-500">Date & time</p>
                  <p className="font-semibold">{fmtLongDateTime(s.hearingDate)}</p>
                  {s.previousHearingDate && <p className="text-xs text-purple-700">Rescheduled from {fmtDateTime(s.previousHearingDate)}{s.rescheduleReason ? `: ${s.rescheduleReason}` : ''}</p>}
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 size-5 text-forest-700" />
                <div>
                  <p className="text-xs uppercase text-charcoal-500">Location</p>
                  <p className="font-semibold">{s.location}</p>
                </div>
              </div>
            </div>
            <h3 className="mb-2 mt-5 font-sans text-sm font-semibold uppercase tracking-wide text-charcoal-500">Reason</h3>
            <p className="whitespace-pre-line text-sm leading-relaxed">{s.reason}</p>
            {s.recipientResponse && (
              <div className="mt-5 rounded-lg border border-charcoal-200 bg-charcoal-50 p-4">
                <p className="text-xs font-semibold uppercase text-charcoal-500">Response from recipient</p>
                <p className="mt-1 text-sm">“{s.recipientResponse}”</p>
              </div>
            )}
          </section>
          <section className="card p-5 sm:p-6">
            <h2 className="mb-4 font-sans text-base font-semibold">Documents</h2>
            <DocumentList docs={s.documents} target={{ summonsId: s.id }} canUpload={(isOfficial && s.status !== 'CLOSED') || (isRecipient && s.can.respond)} onChange={reload} />
          </section>
          <section className="card p-5 sm:p-6">
            <h2 className="mb-4 font-sans text-base font-semibold">History</h2>
            <Timeline items={s.activity} />
          </section>
        </div>
        <aside className="space-y-6">
          <section className="card p-5">
            <h2 className="mb-3 font-sans text-sm font-semibold uppercase tracking-wide text-charcoal-500">Recipient</h2>
            <dl className="space-y-3">
              <DetailItem label="Name">{s.recipientName}</DetailItem>
              <DetailItem label="Phone">{s.recipientPhone}</DetailItem>
              <DetailItem label="Email">{s.recipientEmail}</DetailItem>
              <DetailItem label="Address">{s.recipientAddress}</DetailItem>
              {isOfficial && <DetailItem label="Online account">{s.recipientUserId ? 'Linked: sees it in their dashboard' : 'Not registered'}</DetailItem>}
            </dl>
          </section>
          <section className="card p-5">
            <h2 className="mb-3 font-sans text-sm font-semibold uppercase tracking-wide text-charcoal-500">Record</h2>
            <dl className="space-y-3">
              {s.verificationCode && <DetailItem label="Verification code"><span className="font-mono font-semibold tracking-wider">{s.verificationCode}</span></DetailItem>}
              <DetailItem label="Prepared by">{s.preparedBy ? `${s.preparedBy.firstName} ${s.preparedBy.lastName}` : '—'}</DetailItem>
              <DetailItem label="Issued by">{s.issuedBy ? `${s.issuedBy.firstName} ${s.issuedBy.lastName}${s.issuedBy.staffTitle ? `, ${s.issuedBy.staffTitle}` : ''}` : 'Not yet issued'}</DetailItem>
              <DetailItem label="Issued">{fmtDateTime(s.issuedAt)}</DetailItem>
              <DetailItem label="Delivered">{s.deliveredAt ? `${fmtDateTime(s.deliveredAt)}${s.deliveryMethod ? ` (${s.deliveryMethod})` : ''}` : '—'}</DetailItem>
              <DetailItem label="Acknowledged">{fmtDateTime(s.acknowledgedAt)}</DetailItem>
              {s.case?.id && <DetailItem label="Related case"><Link to={`/app/cases/${s.case.id}`} className="font-mono text-forest-700 hover:underline">{s.case.reference}</Link></DetailItem>}
            </dl>
            {s.status !== 'PENDING' && (
              <Link to={`/verify?ref=${s.reference}&code=${s.verificationCode ?? ''}`} className="mt-4 flex items-center gap-1.5 text-xs font-medium text-forest-700 hover:underline"><ShieldCheck className="size-4" /> Public verification page</Link>
            )}
          </section>
        </aside>
      </div>

      <Modal open={modal === 'reject'} onClose={() => setModal(null)} title="Reject draft summons">
        <SimpleForm busy={busy} fields={[{ name: 'reason', label: 'Reason (sent to the officer who prepared it)', textarea: true, required: true }]} submitLabel="Reject summons" onSubmit={(v) => act('reject', v, 'Summons rejected')()} />
      </Modal>
      <Modal open={modal === 'deliver'} onClose={() => setModal(null)} title="Record delivery">
        <SimpleForm busy={busy} fields={[{ name: 'method', label: 'Delivery method', options: ['Hand delivered by palace messenger', 'SMS & Email', 'WhatsApp', 'Delivered to household member', 'Public announcement'], required: true }, { name: 'note', label: 'Note' }]} submitLabel="Mark delivered" onSubmit={(v) => act('deliver', v, 'Delivery recorded')()} />
      </Modal>
      <Modal open={modal === 'ack'} onClose={() => setModal(null)} title={isRecipient ? 'Acknowledge summons' : 'Record acknowledgement'}>
        <SimpleForm busy={busy} fields={[{ name: 'response', label: isRecipient ? 'Message to the palace (optional)' : 'Note (optional)', textarea: true }]} submitLabel="Acknowledge" note={isRecipient ? 'By acknowledging, you confirm you received this summons.' : undefined} onSubmit={(v) => act('acknowledge', v, 'Summons acknowledged')()} />
      </Modal>
      <Modal open={modal === 'respond'} onClose={() => setModal(null)} title="Respond to the palace">
        <SimpleForm busy={busy} fields={[{ name: 'response', label: 'Your response, e.g. a request to reschedule with reasons', textarea: true, required: true }]} submitLabel="Send response" onSubmit={(v) => act('respond', v, 'Response sent')()} />
      </Modal>
      <Modal open={modal === 'reschedule'} onClose={() => setModal(null)} title="Reschedule summons">
        <SimpleForm
          busy={busy}
          fields={[{ name: 'hearingDate', label: 'New date and time', type: 'datetime-local', required: true, min: toLocalInput(new Date()) }, { name: 'location', label: 'Location', initial: s.location }, { name: 'reason', label: 'Reason', required: true }]}
          submitLabel="Reschedule"
          note="The recipient is notified and must acknowledge the new date."
          onSubmit={(v) => act('reschedule', { ...v, hearingDate: new Date(v.hearingDate).toISOString() }, 'Summons rescheduled')()}
        />
      </Modal>
      <Modal open={modal === 'close'} onClose={() => setModal(null)} title="Close summons">
        <SimpleForm busy={busy} fields={[{ name: 'note', label: 'Closing note, e.g. “Recipient appeared, matter heard”', textarea: true, required: true }]} submitLabel="Close summons" onSubmit={(v) => act('close', v, 'Summons closed')()} />
      </Modal>
    </>
  );
}
