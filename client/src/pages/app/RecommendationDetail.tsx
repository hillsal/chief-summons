import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { REC_CATEGORIES, fmtDateTime, humanize } from '../../lib/format';
import { Alert, Badge, Field, PageLoader, StatusBadge, useAction } from '../../components/ui';

export default function RecommendationDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const { data: r, error, loading, reload } = useApi<any>(`/recommendations/${id}`);
  const [status, setStatus] = useState('APPROVED');
  const [response, setResponse] = useState('');
  const { busy, run } = useAction();
  if (loading && !r) return <PageLoader />;
  if (error) return <Alert>{error}</Alert>;
  if (!r) return null;
  return (
    <>
      <Link to="/app/recommendations" className="mb-4 inline-flex items-center gap-1 text-sm text-charcoal-600 hover:text-forest-700"><ArrowLeft className="size-4" /> Back</Link>
      <div className="grid gap-6 lg:grid-cols-3">
        <article className="card p-5 sm:p-6 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm text-forest-700">{r.reference}</span>
            <Badge tone="gold">{REC_CATEGORIES[r.category]}</Badge>
            <StatusBadge status={r.status} />
          </div>
          <h1 className="mt-3 text-2xl font-bold text-forest-900">{r.title}</h1>
          <p className="mt-1 text-sm text-charcoal-500">By {r.submittedBy.firstName} {r.submittedBy.lastName} · {r.palace.name} · {fmtDateTime(r.createdAt)}</p>
          <p className="mt-5 whitespace-pre-line leading-relaxed text-charcoal-800">{r.description}</p>
          {r.response && (
            <div className="mt-6 rounded-xl border border-forest-200 bg-forest-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-forest-800">Response from the palace</p>
              <p className="mt-2 whitespace-pre-line text-sm">{r.response}</p>
              <p className="mt-2 text-xs text-charcoal-500">{r.respondedBy.firstName} {r.respondedBy.lastName}{r.respondedBy.staffTitle ? `, ${r.respondedBy.staffTitle}` : ''} · {fmtDateTime(r.respondedAt)}</p>
            </div>
          )}
        </article>
        {can('RECOMMENDATION_RESPOND') && (
          <aside className="card h-fit p-5">
            <h2 className="mb-4 font-sans text-base font-semibold">Review & respond</h2>
            <div className="space-y-4">
              <Field label="Decision">
                <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
                  {['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'IMPLEMENTED'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                </select>
              </Field>
              <Field label="Response to the submitter"><textarea className="input min-h-32" value={response} onChange={(e) => setResponse(e.target.value)} /></Field>
              <button className="btn-primary w-full" disabled={busy || response.trim().length < 3} onClick={async () => (await run(() => api.post(`/recommendations/${r.id}/respond`, { status, response }), 'Response sent')) && (setResponse(''), reload())}>
                Send response
              </button>
              <p className="text-xs text-charcoal-500">The submitter is notified by SMS, email and in the app.</p>
            </div>
          </aside>
        )}
      </div>
    </>
  );
}
