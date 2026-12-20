import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { CalendarDays, MapPin } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { CASE_TYPE_SHORT } from '../../lib/format';
import { Alert, EmptyState, PageHeader, PageLoader, StatusBadge } from '../../components/ui';

export default function Hearings() {
  const [view, setView] = useState<'upcoming' | 'past'>('upcoming');
  const query = view === 'upcoming' ? { upcoming: '1' } : { to: new Date().toISOString() };
  const { data, loading, error } = useApi<any[]>('/hearings', query);

  const groups = useMemo(() => {
    const items = view === 'past' ? [...(data ?? [])].reverse() : data ?? [];
    const map = new Map<string, any[]>();
    for (const h of items) {
      const key = new Date(h.scheduledAt).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      map.set(key, [...(map.get(key) ?? []), h]);
    }
    return [...map.entries()];
  }, [data, view]);

  return (
    <>
      <PageHeader title="Hearings" subtitle="Hearing schedule for cases before the palace" />
      <div className="mb-4 inline-flex rounded-lg bg-white p-1 ring-1 ring-charcoal-200">
        {(['upcoming', 'past'] as const).map((v) => (
          <button key={v} onClick={() => setView(v)} className={`rounded-md px-4 py-1.5 text-sm font-medium capitalize ${view === v ? 'bg-forest-800 text-white' : 'text-charcoal-600'}`}>{v}</button>
        ))}
      </div>
      {error && <Alert>{error}</Alert>}
      {loading && !data ? (
        <PageLoader />
      ) : groups.length === 0 ? (
        <div className="card"><EmptyState title={view === 'upcoming' ? 'No upcoming hearings' : 'No past hearings'} /></div>
      ) : (
        <div className="space-y-6">
          {groups.map(([day, items]) => (
            <section key={day}>
              <h2 className="mb-2 flex items-center gap-2 font-sans text-sm font-semibold text-forest-800"><CalendarDays className="size-4 text-gold-600" /> {day}</h2>
              <div className="card divide-y divide-charcoal-100">
                {items.map((h) => (
                  <Link key={h.id} to={`/app/cases/${h.case.id}`} className="flex flex-col gap-2 px-5 py-4 hover:bg-charcoal-50 sm:flex-row sm:items-center sm:gap-5">
                    <span className="w-16 font-display text-xl font-bold text-forest-900">{new Date(h.scheduledAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{h.case.title}</p>
                      <p className="text-xs text-charcoal-500">
                        <span className="font-mono text-forest-700">{h.case.reference}</span> · {CASE_TYPE_SHORT[h.case.type]} · {h.case.complainantName}{h.case.respondentName ? ` v. ${h.case.respondentName}` : ''}
                      </p>
                      <p className="flex items-center gap-1 text-xs text-charcoal-600"><MapPin className="size-3" />{h.location} · {h.case.palace.name}</p>
                    </div>
                    <StatusBadge status={h.status} />
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
