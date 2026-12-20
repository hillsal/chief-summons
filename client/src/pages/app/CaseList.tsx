import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { FilePlus2, Search, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApi, useDebounced } from '../../lib/hooks';
import { usePalaces } from '../../lib/usePalaces';
import { CASE_STATUSES, CASE_TYPES, CASE_TYPE_SHORT, PRIORITIES, fmtDate, humanize } from '../../lib/format';
import type { Paged } from '../../lib/types';
import { Alert, Badge, EmptyState, PageHeader, Pagination, Spinner, StatusBadge } from '../../components/ui';

export default function CaseList() {
  const { user, isOfficial, can } = useAuth();
  const palaces = usePalaces();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') ?? '');
  const q = useDebounced(search);
  const filter = (k: string) => params.get(k) ?? '';
  const setFilter = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    p.delete('page');
    setParams(p, { replace: true });
  };
  const page = Number(params.get('page') ?? 1);
  const { data, loading, error } = useApi<Paged<any>>('/cases', {
    search: q, status: filter('status'), type: filter('type'), priority: filter('priority'), palaceId: filter('palaceId'), assignedToId: filter('assignedToId'), mine: filter('mine'), page,
  });

  return (
    <>
      <PageHeader
        title={isOfficial ? 'Cases' : 'My cases'}
        subtitle={isOfficial ? 'Complaints, disputes, petitions and requests submitted to the palace' : 'Matters you have submitted to the palace'}
        actions={(!isOfficial || can('CASE_REGISTER')) && <Link to="/app/cases/new" className="btn-primary"><FilePlus2 className="size-4" /> {isOfficial ? 'Register case' : 'Submit a matter'}</Link>}
      />
      <div className="card">
        <div className="grid gap-3 border-b border-charcoal-200 p-4 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center">
          <div className="relative sm:col-span-2 lg:min-w-64 lg:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-charcoal-400" />
            <input className="input pl-9" placeholder="Search by reference, title or name…" value={search} onChange={(e) => { setSearch(e.target.value); setFilter('search', e.target.value); }} aria-label="Search cases" />
          </div>
          <select className="input lg:w-44" value={filter('status')} onChange={(e) => setFilter('status', e.target.value)} aria-label="Status">
            <option value="">All statuses</option>
            {CASE_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </select>
          <select className="input lg:w-48" value={filter('type')} onChange={(e) => setFilter('type', e.target.value)} aria-label="Type">
            <option value="">All types</option>
            {Object.entries(CASE_TYPE_SHORT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          {isOfficial && (
            <select className="input lg:w-36" value={filter('priority')} onChange={(e) => setFilter('priority', e.target.value)} aria-label="Priority">
              <option value="">Any priority</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{humanize(p)}</option>)}
            </select>
          )}
          {user!.role === 'SUPER_ADMIN' && (
            <select className="input lg:w-48" value={filter('palaceId')} onChange={(e) => setFilter('palaceId', e.target.value)} aria-label="Palace">
              <option value="">All palaces</option>
              {palaces.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          {isOfficial && user!.role !== 'SUPER_ADMIN' && (
            <button className={`btn-sm btn ${filter('mine') ? 'bg-forest-800 text-white' : 'btn-outline'}`} onClick={() => setFilter('mine', filter('mine') ? '' : 'assigned')} aria-pressed={!!filter('mine')}>
              <UserCheck className="size-4" /> Assigned to me
            </button>
          )}
        </div>
        {error && <div className="p-4"><Alert>{error}</Alert></div>}
        {loading && !data ? (
          <div className="flex justify-center py-16"><Spinner className="size-7" /></div>
        ) : !data?.items.length ? (
          <EmptyState title="No cases found" text="Try adjusting your search or filters." />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="bg-charcoal-50 text-left text-xs uppercase tracking-wide text-charcoal-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Matter</th>
                    {isOfficial && <th className="px-4 py-3 font-medium">Complainant</th>}
                    {isOfficial && <th className="px-4 py-3 font-medium">Assigned</th>}
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Filed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-100">
                  {data.items.map((c) => (
                    <tr key={c.id} className="hover:bg-gold-50/50">
                      <td className="whitespace-nowrap px-4 py-3">
                        <Link to={`/app/cases/${c.id}`} className="font-mono text-xs font-semibold text-forest-700 hover:underline">{c.reference}</Link>
                        {user!.role === 'SUPER_ADMIN' && <p className="text-xs text-charcoal-500">{c.palace.name}</p>}
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <Link to={`/app/cases/${c.id}`} className="line-clamp-1 font-medium text-charcoal-900 hover:text-forest-700">{c.title}</Link>
                        <p className="flex items-center gap-1.5 text-xs text-charcoal-500">
                          {CASE_TYPE_SHORT[c.type]}
                          {isOfficial && (c.priority === 'HIGH' || c.priority === 'URGENT') && <StatusBadge status={c.priority} />}
                          {c.isConfidential && <Badge tone="purple">Confidential</Badge>}
                        </p>
                      </td>
                      {isOfficial && <td className="px-4 py-3 text-charcoal-700">{c.complainantName}</td>}
                      {isOfficial && <td className="px-4 py-3 text-charcoal-700">{c.assignedTo ? `${c.assignedTo.firstName} ${c.assignedTo.lastName}` : <span className="text-charcoal-400">Unassigned</span>}</td>}
                      <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                      <td className="whitespace-nowrap px-4 py-3 text-charcoal-600">{fmtDate(c.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile cards */}
            <ul className="divide-y divide-charcoal-100 md:hidden">
              {data.items.map((c) => (
                <li key={c.id}>
                  <Link to={`/app/cases/${c.id}`} className="block px-4 py-3 active:bg-charcoal-50">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-forest-700">{c.reference}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    <p className="mt-1 font-medium">{c.title}</p>
                    <p className="text-xs text-charcoal-500">{CASE_TYPES[c.type]} · {fmtDate(c.createdAt)}</p>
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
