import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Lightbulb, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { usePalaces } from '../../lib/usePalaces';
import { REC_CATEGORIES, REC_STATUSES, fmtDate, humanize } from '../../lib/format';
import type { Paged } from '../../lib/types';
import { Alert, Badge, EmptyState, Field, Modal, PageHeader, Pagination, Spinner, StatusBadge, useAction } from '../../components/ui';

export default function Recommendations() {
  const { isOfficial, user } = useAuth();
  const palaces = usePalaces();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(params.get('new') === '1');
  const status = params.get('status') ?? '';
  const category = params.get('category') ?? '';
  const page = params.get('page') ?? '1';
  const { data, loading, error, reload } = useApi<Paged<any>>('/recommendations', { status, category, page });
  const [f, setF] = useState({ palaceId: user!.palaceId ?? '', category: 'NEW_SERVICE', title: '', description: '' });
  const { busy, run } = useAction();
  const setFilter = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    p.delete('new');
    if (k !== 'page') p.delete('page');
    setParams(p, { replace: true });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => api.post('/recommendations', f), 'Thank you! Your recommendation has been submitted.')) {
      setOpen(false);
      setF({ ...f, title: '', description: '' });
      void reload();
    }
  };

  return (
    <>
      <PageHeader
        title="Recommendations"
        subtitle={isOfficial ? 'Suggestions from the community for the palace and the system' : 'Help improve the palace and this system with your suggestions'}
        actions={<button className="btn-primary" onClick={() => setOpen(true)}><Plus className="size-4" /> New recommendation</button>}
      />
      <div className="card">
        <div className="flex flex-col gap-3 border-b border-charcoal-200 p-4 sm:flex-row">
          <select className="input sm:w-48" value={status} onChange={(e) => setFilter('status', e.target.value)} aria-label="Status">
            <option value="">All statuses</option>
            {REC_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </select>
          <select className="input sm:w-72" value={category} onChange={(e) => setFilter('category', e.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {Object.entries(REC_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {error && <div className="p-4"><Alert>{error}</Alert></div>}
        {loading && !data ? (
          <div className="flex justify-center py-16"><Spinner className="size-7" /></div>
        ) : !data?.items.length ? (
          <EmptyState title="No recommendations yet" text="Ideas for new services, community initiatives or system features are welcome." action={<button className="btn-gold" onClick={() => setOpen(true)}>Make a recommendation</button>} />
        ) : (
          <>
            <ul className="divide-y divide-charcoal-100">
              {data.items.map((r) => (
                <li key={r.id}>
                  <Link to={`/app/recommendations/${r.id}`} className="flex gap-4 px-5 py-4 hover:bg-charcoal-50">
                    <span className="mt-0.5 hidden size-9 shrink-0 items-center justify-center rounded-lg bg-gold-100 text-gold-700 sm:flex"><Lightbulb className="size-5" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-forest-700">{r.reference}</span>
                        <Badge tone="gold">{REC_CATEGORIES[r.category]}</Badge>
                      </div>
                      <p className="mt-1 font-medium">{r.title}</p>
                      <p className="line-clamp-1 text-sm text-charcoal-600">{r.description}</p>
                      <p className="mt-1 text-xs text-charcoal-500">{isOfficial ? `${r.submittedBy.firstName} ${r.submittedBy.lastName} · ` : ''}{r.palace.name} · {fmtDate(r.createdAt)}</p>
                    </div>
                    <StatusBadge status={r.status} />
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={(p) => setFilter('page', String(p))} />
          </>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="New recommendation" wide>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Palace" required>
              <select className="input" value={f.palaceId} onChange={(e) => setF({ ...f, palaceId: e.target.value })} required>
                <option value="">Select…</option>
                {palaces.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="Category" required>
              <select className="input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
                {Object.entries(REC_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Title" required><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required minLength={5} maxLength={160} /></Field>
          <Field label="Your recommendation" required hint="Explain the idea and how it would help the community or the palace."><textarea className="input min-h-36" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} required minLength={20} /></Field>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-outline" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn-primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit recommendation'}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
