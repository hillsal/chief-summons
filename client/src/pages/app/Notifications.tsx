import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { fmtDateTime } from '../../lib/format';
import { EmptyState, PageHeader, Pagination, Spinner } from '../../components/ui';

export default function Notifications() {
  const [page, setPage] = useState(1);
  const [unread, setUnread] = useState(false);
  const { data, loading, reload } = useApi<any>('/notifications', { page, unread: unread ? '1' : undefined });
  const nav = useNavigate();
  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Updates on your cases, summons, hearings and recommendations"
        actions={<button className="btn-outline" onClick={() => api.post('/notifications/read-all').then(reload)}><CheckCheck className="size-4" /> Mark all read</button>}
      />
      <label className="mb-4 inline-flex items-center gap-2 text-sm"><input type="checkbox" className="accent-forest-700" checked={unread} onChange={(e) => { setUnread(e.target.checked); setPage(1); }} /> Unread only</label>
      <div className="card">
        {loading && !data ? (
          <div className="flex justify-center py-16"><Spinner className="size-7" /></div>
        ) : !data?.items.length ? (
          <EmptyState title="No notifications" />
        ) : (
          <>
            <ul className="divide-y divide-charcoal-100">
              {data.items.map((n: any) => (
                <li key={n.id}>
                  <button
                    className={`flex w-full gap-3 px-5 py-4 text-left hover:bg-charcoal-50 ${n.readAt ? '' : 'bg-gold-50'}`}
                    onClick={async () => {
                      if (!n.readAt) await api.post(`/notifications/${n.id}/read`);
                      if (n.link) nav(n.link);
                      else void reload();
                    }}
                  >
                    <Bell className={`mt-0.5 size-5 shrink-0 ${n.readAt ? 'text-charcoal-400' : 'text-gold-600'}`} />
                    <div className="min-w-0">
                      <p className={`text-sm ${n.readAt ? '' : 'font-semibold'}`}>{n.title}</p>
                      <p className="whitespace-pre-line text-sm text-charcoal-600">{n.body}</p>
                      <p className="mt-1 text-xs text-charcoal-400">{fmtDateTime(n.createdAt)}{!n.readAt && ' · Unread'}</p>
                    </div>
                  </button>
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
