import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { fmtDateTime } from '../../lib/format';
import { Field, PageHeader, PageLoader, StatusBadge, useAction } from '../../components/ui';

export default function Settings() {
  const { data } = useApi<any>('/settings');
  const log = useApi<any>('/notifications/delivery-log', { pageSize: 15 });
  const [f, setF] = useState<any>(null);
  const { busy, run } = useAction();
  useEffect(() => data && setF(data), [data]);
  if (!f) return <PageLoader />;
  const save = (e: FormEvent) => {
    e.preventDefault();
    void run(() => api.put('/settings', f), 'Settings saved');
  };
  return (
    <>
      <PageHeader title="System settings" subtitle="Platform-wide configuration" />
      <div className="grid gap-6 xl:grid-cols-2">
        <form onSubmit={save} className="card space-y-4 p-5 sm:p-6">
          <h2 className="font-sans text-base font-semibold">General</h2>
          <Field label="Platform name"><input className="input" value={f.platformName} onChange={(e) => setF({ ...f, platformName: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Support email"><input className="input" type="email" value={f.supportEmail} onChange={(e) => setF({ ...f, supportEmail: e.target.value })} /></Field>
            <Field label="Support phone"><input className="input" value={f.supportPhone} onChange={(e) => setF({ ...f, supportPhone: e.target.value })} /></Field>
          </div>
          <Field label="Default hearing location"><input className="input" value={f.defaultHearingLocation} onChange={(e) => setF({ ...f, defaultHearingLocation: e.target.value })} /></Field>
          <Field label="Announcement banner" hint="Optional notice, e.g. planned maintenance"><input className="input" value={f.maintenanceMessage} onChange={(e) => setF({ ...f, maintenanceMessage: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-forest-700" checked={f.allowRegistration} onChange={(e) => setF({ ...f, allowRegistration: e.target.checked })} /> Allow public self-registration</label>
          <div className="flex justify-end"><button className="btn-primary" disabled={busy}>Save settings</button></div>
        </form>
        <section className="card overflow-hidden">
          <div className="border-b border-charcoal-200 px-5 py-4">
            <h2 className="font-sans text-base font-semibold">Outbound delivery log</h2>
            <p className="text-xs text-charcoal-500">Email, SMS and WhatsApp messages. Providers are configured with server environment variables.</p>
          </div>
          <ul className="max-h-[32rem] divide-y divide-charcoal-100 overflow-y-auto">
            {log.data?.items.map((n: any) => (
              <li key={n.id} className="px-5 py-3 text-sm">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-charcoal-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase">{n.channel}</span>
                  <span className="truncate font-medium">{n.title}</span>
                  <span className="ml-auto"><StatusBadge status={n.status} /></span>
                </div>
                <p className="mt-0.5 text-xs text-charcoal-500">{n.recipient} · {fmtDateTime(n.createdAt)}</p>
                {n.error && <p className="text-xs text-red-700">{n.error}</p>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
