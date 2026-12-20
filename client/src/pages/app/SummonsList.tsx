import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ScrollText, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApi, useDebounced } from '../../lib/hooks';
import { SUMMONS_STATUSES, fmtDate, fmtDateTime, humanize } from '../../lib/format';
import type { Paged } from '../../lib/types';
import { Alert, EmptyState, PageHeader, Pagination, Spinner, StatusBadge } from '../../components/ui';

export default function SummonsList() {
  const { isOfficial, can, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') ?? '');
  const q = useDebounced(search);
  const setFilter = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    if (k !== 'page') p.delete('page');
    setParams(p, { replace: true });
  };
  const status = params.get('status') ?? '';
  const { data, loading, error } = useApi<Paged<any>>('/summons', { search: q, status, page: params.get('page') ?? 1 });

  return (
    <>
      <PageHeader
        title={isOfficial ? 'Summons' : 'My summons'}
        subtitle={isOfficial ? 'Prepare, approve, issue and track official summons' : 'Official summons addressed to you'}
        actions={can('SUMMONS_PREPARE') && <Link to="/app/summons/new" className="btn-primary"><ScrollText className="size-4" /> Prepare summons</Link>}
      />
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {['', ...SUMMONS_STATUSES].filter((s) => isOfficial || s !== 'PENDING').map((s) => (
          <button key={s} onClick={() => setFilter('status', s)} className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium ${status === s ? 'bg-forest-800 text-white' : 'bg-white text-charcoal-700 ring-1 ring-charcoal-200 hover:bg-charcoal-50'}`}>
            {s ? humanize(s) : 'All'}
            {s === 'PENDING' && can('SUMMONS_ISSUE') && ' (awaiting approval)'}
          </button>
        ))}
      </div>
      <div className="card">
        <div className="border-b border-charcoal-200 p-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-charcoal-400" />
            <input className="input pl-9" placeholder="Search reference, recipient, reason…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search summons" />
          </div>
        </div>
        {error && <div className="p-4"><Alert>{error}</Alert></div>}
        {loading && !data ? (
          <div className="flex justify-center py-16"><Spinner className="size-7" /></div>
        ) : !data?.items.length ? (
          <EmptyState title="No summons found" text={isOfficial ? undefined : 'You have not received any summons.'} />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="bg-charcoal-50 text-left text-xs uppercase tracking-wide text-charcoal-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">{isOfficial ? 'Recipient' : 'Palace'}</th>
                    <th className="px-4 py-3 font-medium">Reason</th>
                    <th className="px-4 py-3 font-medium">Hearing</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-100">
                  {data.items.map((s) => (
                    <tr key={s.id} className="hover:bg-gold-50/50">
                      <td className="whitespace-nowrap px-4 py-3">
                        <Link to={`/app/summons/${s.id}`} className="font-mono text-xs font-semibold text-forest-700 hover:underline">{s.reference}</Link>
                        {s.case && <p className="text-xs text-charcoal-500">Case {s.case.reference}</p>}
                        {user!.role === 'SUPER_ADMIN' && <p className="text-xs text-charcoal-500">{s.palace.name}</p>}
                      </td>
                      <td className="px-4 py-3">{isOfficial ? s.recipientName : s.palace.name}</td>
                      <td className="max-w-xs px-4 py-3"><p className="line-clamp-2 text-charcoal-700">{s.reason}</p></td>
                      <td className="whitespace-nowrap px-4 py-3 text-charcoal-700">{fmtDateTime(s.hearingDate)}<p className="text-xs text-charcoal-500">{s.location}</p></td>
                      <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-charcoal-100 md:hidden">
              {data.items.map((s) => (
                <li key={s.id}>
                  <Link to={`/app/summons/${s.id}`} className="block px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-forest-700">{s.reference}</span>
                      <StatusBadge status={s.status} />
                    </div>
                    <p className="mt-1 font-medium">{isOfficial ? s.recipientName : s.palace.name}</p>
                    <p className="text-xs text-charcoal-500">Hearing {fmtDate(s.hearingDate)} · {s.location}</p>
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={(p) => setFilter('page', String(p))} />
          </>
        )}
      </div>
    </>
  );
}
