import { useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../../lib/api';
import { useApi, useDebounced } from '../../lib/hooks';
import { ROLE_LABEL, fmtDate, fmtDateTime } from '../../lib/format';
import type { Paged, User } from '../../lib/types';
import { useAuth } from '../../context/AuthContext';
import { Badge, EmptyState, PageHeader, Pagination, Spinner, useAction } from '../../components/ui';

export default function Users() {
  const { user: me } = useAuth();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const { data, loading, reload } = useApi<Paged<User>>('/users', { search: q, role, status, page });
  const { run } = useAction();

  return (
    <>
      <PageHeader title="Users" subtitle="All registered accounts on the platform. Register chiefs and staff from Staff & permissions." />
      <div className="card">
        <div className="flex flex-col gap-3 border-b border-charcoal-200 p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-charcoal-400" />
            <input className="input pl-9" placeholder="Search name, email or phone…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search users" />
          </div>
          <select className="input sm:w-52" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} aria-label="Role">
            <option value="">All roles</option>
            {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className="input sm:w-36" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status">
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        {loading && !data ? (
          <div className="flex justify-center py-16"><Spinner className="size-7" /></div>
        ) : !data?.items.length ? (
          <EmptyState title="No users found" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-charcoal-50 text-left text-xs uppercase tracking-wide text-charcoal-500">
                  <tr><th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Role</th><th className="px-4 py-3 font-medium">Palace</th><th className="px-4 py-3 font-medium">Joined</th><th className="px-4 py-3 font-medium">Last login</th><th className="px-4 py-3 font-medium">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-charcoal-100">
                  {data.items.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3"><p className="font-medium">{u.fullName}</p><p className="text-xs text-charcoal-500">{u.email}{u.phone ? ` · ${u.phone}` : ''}</p></td>
                      <td className="px-4 py-3">{ROLE_LABEL[u.role]}{u.staffTitle && <p className="text-xs text-charcoal-500">{u.staffTitle}</p>}</td>
                      <td className="px-4 py-3 text-charcoal-700">{u.palace?.name ?? '—'}</td>
                      <td className="px-4 py-3 text-charcoal-600">{fmtDate(u.createdAt)}</td>
                      <td className="px-4 py-3 text-charcoal-600">{fmtDateTime(u.lastLoginAt)}</td>
                      <td className="px-4 py-3">
                        {u.id === me!.id ? (
                          <Badge tone="green">You</Badge>
                        ) : (
                          <button className={`btn-sm btn ${u.isActive ? 'btn-outline' : 'bg-red-50 text-red-800'}`} onClick={async () => (await run(() => api.patch(`/users/${u.id}`, { isActive: !u.isActive }), u.isActive ? 'User deactivated' : 'User reactivated')) && reload()}>
                            {u.isActive ? 'Active · Deactivate' : 'Inactive · Reactivate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
          </>
        )}
      </div>
    </>
  );
}
