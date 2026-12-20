import { useState } from 'react';
import { Mail, Phone } from 'lucide-react';
import { api } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { fmtDateTime, humanize } from '../../lib/format';
import { EmptyState, PageHeader, Pagination, Spinner, StatusBadge, useAction } from '../../components/ui';

export default function Messages() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const { data, loading, reload } = useApi<any>('/contact', { status, page });
  const { run } = useAction();
  const update = async (id: string, s: string) => (await run(() => api.patch(`/contact/${id}`, { status: s }))) && reload();

  return (
    <>
      <PageHeader title="Contact inbox" subtitle="Messages sent through “Contact the palace”" />
      <div className="mb-4 flex gap-2 overflow-x-auto">
        {['', 'NEW', 'READ', 'RESPONDED', 'ARCHIVED'].map((s) => (
          <button key={s} onClick={() => { setStatus(s); setPage(1); }} className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${status === s ? 'bg-forest-800 text-white' : 'bg-white ring-1 ring-charcoal-200'}`}>{s ? humanize(s) : 'All'}</button>
        ))}
      </div>
      <div className="card">
        {loading && !data ? (
          <div className="flex justify-center py-16"><Spinner className="size-7" /></div>
        ) : !data?.items.length ? (
          <EmptyState title="No messages" />
        ) : (
          <>
            <ul className="divide-y divide-charcoal-100">
              {data.items.map((m: any) => (
                <li key={m.id} className={`px-5 py-4 ${m.status === 'NEW' ? 'bg-gold-50' : ''}`}>
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{m.subject}</p>
                      <p className="text-xs text-charcoal-500">{m.name} · {m.palace?.name ?? 'General enquiry'} · {fmtDateTime(m.createdAt)}</p>
                    </div>
                    <StatusBadge status={m.status} />
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm text-charcoal-700">{m.message}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {m.email && <a href={`mailto:${m.email}?subject=Re: ${encodeURIComponent(m.subject)}`} onClick={() => update(m.id, 'RESPONDED')} className="btn-outline btn-sm"><Mail className="size-4" /> {m.email}</a>}
                    {m.phone && <a href={`tel:${m.phone}`} className="btn-outline btn-sm"><Phone className="size-4" /> {m.phone}</a>}
                    <select className="input ml-auto w-auto py-1.5 text-xs" value={m.status} onChange={(e) => update(m.id, e.target.value)} aria-label="Message status">
                      {['NEW', 'READ', 'RESPONDED', 'ARCHIVED'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                    </select>
                  </div>
                </li>
              ))}
            </ul>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
          </>
        )}
      </div>
    </>
  );
}
