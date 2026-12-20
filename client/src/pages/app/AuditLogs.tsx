import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useApi, useDebounced } from '../../lib/hooks';
import { fmtDateTime, humanize } from '../../lib/format';
import { EmptyState, PageHeader, Pagination, Spinner } from '../../components/ui';

export default function AuditLogs() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const q = useDebounced(search);
  const { data, loading } = useApi<any>('/audit', { page, action, search: q, from: from || undefined, pageSize: 30 });
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <>
      <PageHeader title="Audit logs" subtitle="A tamper-evident record of every administrative action: who did what, when and from where" />
      <div className="card">
        <div className="flex flex-col gap-3 border-b border-charcoal-200 p-4 sm:flex-row">
          <input className="input sm:flex-1" placeholder="Search action, record ID or user email…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search" />
          <select className="input sm:w-64" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} aria-label="Action">
            <option value="">All actions</option>
            {data?.actions?.map((a: string) => <option key={a} value={a}>{humanize(a)}</option>)}
          </select>
          <input className="input sm:w-44" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="From date" />
        </div>
        {loading && !data ? (
          <div className="flex justify-center py-16"><Spinner className="size-7" /></div>
        ) : !data?.items.length ? (
          <EmptyState title="No log entries" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-charcoal-50 text-left text-xs uppercase tracking-wide text-charcoal-500">
                  <tr><th className="px-4 py-3 font-medium">Time</th><th className="px-4 py-3 font-medium">Actor</th><th className="px-4 py-3 font-medium">Action</th><th className="px-4 py-3 font-medium">Record</th><th className="px-4 py-3 font-medium">IP address</th></tr>
                </thead>
                <tbody className="divide-y divide-charcoal-100">
                  {data.items.map((l: any) => (
                    <tr key={l.id} className="cursor-pointer align-top hover:bg-charcoal-50" onClick={() => setExpanded(expanded === l.id ? null : l.id)}>
                      <td className="whitespace-nowrap px-4 py-2.5 text-charcoal-600">{fmtDateTime(l.createdAt)}</td>
                      <td className="px-4 py-2.5">{l.actor ? <><p>{l.actor.firstName} {l.actor.lastName}</p><p className="text-xs text-charcoal-500">{l.actor.email}</p></> : <span className="text-charcoal-400">System / anonymous</span>}</td>
                      <td className="px-4 py-2.5">
                        <span className={`font-medium ${/FAILED|REUSE|REJECT|DELETED/.test(l.action) ? 'text-red-700' : 'text-charcoal-900'}`}>{humanize(l.action)}</span>
                        {expanded === l.id && l.metadata && <pre className="mt-2 max-w-md overflow-x-auto rounded bg-charcoal-900 p-2 text-[11px] text-charcoal-100">{JSON.stringify(l.metadata, null, 2)}</pre>}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-charcoal-600">{l.entityType}<br /><span className="font-mono">{l.entityId?.slice(0, 8)}</span></td>
                      <td className="px-4 py-2.5 font-mono text-xs text-charcoal-500">{l.ip}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
          </>
        )}
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-charcoal-500"><ShieldCheck className="size-4" /> Audit entries cannot be edited or deleted from the application.</p>
    </>
  );
}
