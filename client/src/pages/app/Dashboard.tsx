import { Link } from 'react-router';
import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle, ArrowRight, Building2, CalendarDays, CheckCircle2, Clock, Crown, FilePlus2, FileText, Lightbulb, MapPin, ScrollText, UserCog, Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApi } from '../../lib/hooks';
import { CASE_TYPE_SHORT, fmtDate, fmtLongDateTime, humanize, timeAgo } from '../../lib/format';
import { Alert, EmptyState, PageHeader, PageLoader, StatusBadge } from '../../components/ui';
import { HBarChart, TrendChart } from '../../components/charts';

function Stat({ label, value, icon: Icon, to, accent }: { label: string; value: number; icon: LucideIcon; to?: string; accent?: boolean }) {
  const body = (
    <div className={`card flex h-full items-start justify-between gap-2 p-3.5 transition sm:gap-3 sm:p-4 ${to ? 'hover:border-gold-400 hover:shadow-md' : ''}`}>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-charcoal-500 [overflow-wrap:anywhere] sm:text-xs">{label}</p>
        <p className="mt-1 font-display text-3xl font-bold tabular-nums text-forest-900">{value.toLocaleString()}</p>
      </div>
      <span className={`hidden size-10 shrink-0 items-center justify-center rounded-lg min-[400px]:flex ${accent ? 'bg-gold-100 text-gold-800' : 'bg-forest-50 text-forest-700'}`}>
        <Icon className="size-5" />
      </span>
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

function UpcomingHearings({ items }: { items: any[] }) {
  return (
    <section className="card">
      <div className="flex items-center justify-between border-b border-charcoal-200 px-5 py-4">
        <h2 className="font-sans text-base font-semibold">Upcoming hearings</h2>
        <Link to="/app/hearings" className="text-sm font-medium text-forest-700 hover:underline">View all</Link>
      </div>
      {items.length === 0 ? (
        <EmptyState title="No upcoming hearings" />
      ) : (
        <ul className="divide-y divide-charcoal-100">
          {items.map((h) => {
            const d = new Date(h.scheduledAt);
            return (
              <li key={h.id}>
                <Link to={`/app/cases/${h.case.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-charcoal-50">
                  <div className="w-12 shrink-0 rounded-lg bg-forest-800 py-1 text-center text-white">
                    <p className="text-[10px] uppercase text-gold-300">{d.toLocaleDateString('en-GB', { month: 'short' })}</p>
                    <p className="font-display text-lg font-bold leading-tight">{d.getDate()}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-charcoal-900">{h.case.title}</p>
                    <p className="truncate text-xs text-charcoal-500">
                      {d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · {h.location}
                    </p>
                  </div>
                  {h.status === 'RESCHEDULED' && <StatusBadge status="RESCHEDULED" />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function OfficialDashboard({ data }: { data: any }) {
  const { user, can } = useAuth();
  const s = data.stats;
  const admin = user!.role === 'SUPER_ADMIN';
  return (
    <>
      <PageHeader
        title={`Akwaaba, ${user!.firstName}`}
        subtitle={admin ? 'Platform overview across all palaces' : `${user!.palace?.name} · ${user!.staffTitle ?? ''}`}
        actions={
          <>
            {can('CASE_REGISTER') && <Link to="/app/cases/new" className="btn-outline"><FilePlus2 className="size-4" /> Register case</Link>}
            {can('SUMMONS_PREPARE') && <Link to="/app/summons/new" className="btn-primary"><ScrollText className="size-4" /> New summons</Link>}
          </>
        }
      />

      {(s.pendingSummons > 0 && can('SUMMONS_ISSUE')) || s.unassignedCases > 0 ? (
        <div className="mb-6 grid gap-3 md:grid-cols-2">
          {s.pendingSummons > 0 && can('SUMMONS_ISSUE') && (
            <Link to="/app/summons?status=PENDING" className="flex items-center gap-3 rounded-xl border border-gold-300 bg-gold-50 px-4 py-3 text-sm hover:bg-gold-100">
              <Crown className="size-5 text-gold-700" />
              <span><strong>{s.pendingSummons}</strong> summons awaiting your approval</span>
              <ArrowRight className="ml-auto size-4 text-gold-700" />
            </Link>
          )}
          {s.unassignedCases > 0 && (
            <Link to="/app/cases?assignedToId=none" className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm hover:bg-amber-100">
              <AlertTriangle className="size-5 text-amber-700" />
              <span><strong>{s.unassignedCases}</strong> open case{s.unassignedCases === 1 ? '' : 's'} not yet assigned</span>
              <ArrowRight className="ml-auto size-4 text-amber-700" />
            </Link>
          )}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label={admin ? 'Registered users' : 'Community members'} value={s.totalUsers} icon={Users} to={admin ? '/app/users' : undefined} />
        <Stat label="Chiefs" value={s.totalChiefs} icon={Crown} accent to={can('STAFF_MANAGE') ? '/app/staff' : undefined} />
        <Stat label="Palace staff" value={s.totalStaff} icon={UserCog} to={can('STAFF_MANAGE') ? '/app/staff' : undefined} />
        {admin ? <Stat label="Palaces" value={s.totalPalaces} icon={Building2} to="/app/palaces" /> : <Stat label="Upcoming hearings" value={s.upcomingHearings} icon={CalendarDays} to="/app/hearings" />}
        <Stat label="Total cases" value={s.totalCases} icon={FileText} to="/app/cases" />
        <Stat label="Pending cases" value={s.pendingCases} icon={Clock} accent to="/app/cases?status=SUBMITTED" />
        <Stat label="Completed cases" value={s.completedCases} icon={CheckCircle2} to="/app/cases?status=RESOLVED" />
        <Stat label="Issued summons" value={s.issuedSummons} icon={ScrollText} to="/app/summons" />
        <Stat label="Pending recommendations" value={s.pendingRecommendations} icon={Lightbulb} accent to="/app/recommendations?status=PENDING" />
        {admin && <Stat label="Upcoming hearings" value={s.upcomingHearings} icon={CalendarDays} to="/app/hearings" />}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <TrendChart data={data.charts.monthly} />
        </div>
        <UpcomingHearings items={data.upcomingHearings} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <HBarChart title="Cases by status" subtitle="All cases in scope" data={data.charts.casesByStatus.map((r: any) => ({ label: humanize(r.status), value: r.count }))} valueName="Cases" />
        <HBarChart title="Cases by type" subtitle="What the community brings to the palace" data={data.charts.casesByType.map((r: any) => ({ label: CASE_TYPE_SHORT[r.type], value: r.count }))} valueName="Cases" />
        <HBarChart title="Summons by status" data={data.charts.summonsByStatus.map((r: any) => ({ label: humanize(r.status), value: r.count }))} valueName="Summons" />
        {admin ? (
          <HBarChart title="Cases by palace" data={data.charts.palaceBreakdown.map((p: any) => ({ label: p.name, value: p.cases }))} valueName="Cases" />
        ) : (
          <RecentActivity items={data.recentActivity} />
        )}
      </div>
      {admin && <div className="mt-6"><RecentActivity items={data.recentActivity} /></div>}
    </>
  );
}

function RecentActivity({ items }: { items: any[] }) {
  return (
    <section className="card">
      <h2 className="border-b border-charcoal-200 px-5 py-4 font-sans text-base font-semibold">Recent activity</h2>
      {items.length === 0 ? (
        <EmptyState title="No activity yet" />
      ) : (
        <ul className="divide-y divide-charcoal-100">
          {items.map((a) => {
            const link = a.case ? `/app/cases/${a.case.id}` : a.summons ? `/app/summons/${a.summons.id}` : null;
            return (
              <li key={a.id} className="px-5 py-3 text-sm">
                <p className="text-charcoal-800">
                  {link ? <Link to={link} className="font-mono text-xs font-semibold text-forest-700 hover:underline">{a.case?.reference ?? a.summons?.reference}</Link> : null} {a.description}
                </p>
                <p className="mt-0.5 text-xs text-charcoal-500">
                  {a.actor ? `${a.actor.firstName} ${a.actor.lastName} · ` : ''}
                  {timeAgo(a.createdAt)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function CommunityDashboard({ data }: { data: any }) {
  const { user } = useAuth();
  const s = data.stats;
  return (
    <>
      <PageHeader
        title={`Akwaaba, ${user!.firstName}`}
        subtitle="Your matters with the palace at a glance"
        actions={<Link to="/app/cases/new" className="btn-primary"><FilePlus2 className="size-4" /> Submit a complaint</Link>}
      />
      {s.awaitingAck > 0 && (
        <div className="mb-6">
          <Link to="/app/summons" className="flex items-center gap-3 rounded-xl border border-gold-400 bg-gold-50 px-4 py-3 text-sm hover:bg-gold-100">
            <ScrollText className="size-5 text-gold-700" />
            <span>You have <strong>{s.awaitingAck}</strong> summons awaiting your acknowledgement.</span>
            <ArrowRight className="ml-auto size-4" />
          </Link>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <Stat label="My cases" value={s.myCases} icon={FileText} to="/app/cases" />
        <Stat label="Open cases" value={s.openCases} icon={Clock} accent to="/app/cases" />
        <Stat label="Resolved" value={s.resolvedCases} icon={CheckCircle2} />
        <Stat label="Summons received" value={s.summonsReceived} icon={ScrollText} to="/app/summons" />
        <Stat label="Awaiting acknowledgement" value={s.awaitingAck} icon={AlertTriangle} accent to="/app/summons" />
        <Stat label="My recommendations" value={s.myRecommendations} icon={Lightbulb} to="/app/recommendations" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <div className="flex items-center justify-between border-b border-charcoal-200 px-5 py-4">
            <h2 className="font-sans text-base font-semibold">My recent cases</h2>
            <Link to="/app/cases" className="text-sm font-medium text-forest-700 hover:underline">View all</Link>
          </div>
          {data.recentCases.length === 0 ? (
            <EmptyState title="No cases yet" text="When you submit a complaint or petition, it will appear here." action={<Link to="/app/cases/new" className="btn-gold">Submit your first matter</Link>} />
          ) : (
            <ul className="divide-y divide-charcoal-100">
              {data.recentCases.map((c: any) => (
                <li key={c.id}>
                  <Link to={`/app/cases/${c.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-charcoal-50">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-xs text-forest-700">{c.reference}</p>
                      <p className="truncate text-sm font-medium">{c.title}</p>
                      <p className="text-xs text-charcoal-500">Updated {timeAgo(c.updatedAt)}</p>
                    </div>
                    <StatusBadge status={c.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <UpcomingHearings items={data.upcomingHearings} />
      </div>

      {data.recentSummons.length > 0 && (
        <section className="card mt-6">
          <h2 className="border-b border-charcoal-200 px-5 py-4 font-sans text-base font-semibold">Summons addressed to me</h2>
          <ul className="divide-y divide-charcoal-100">
            {data.recentSummons.map((s: any) => (
              <li key={s.id}>
                <Link to={`/app/summons/${s.id}`} className="flex flex-col gap-1 px-5 py-3 hover:bg-charcoal-50 sm:flex-row sm:items-center sm:gap-4">
                  <span className="font-mono text-xs text-forest-700">{s.reference}</span>
                  <span className="text-sm">{s.palace.name}</span>
                  <span className="flex items-center gap-1 text-xs text-charcoal-500"><MapPin className="size-3" />{fmtLongDateTime(s.hearingDate)}</span>
                  <span className="sm:ml-auto"><StatusBadge status={s.status} /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="mt-6 text-xs text-charcoal-500">Member since {fmtDate(user!.createdAt)}</p>
    </>
  );
}

export default function Dashboard() {
  const { data, error, loading } = useApi<any>('/dashboard');
  if (loading && !data) return <PageLoader />;
  if (error) return <Alert>{error}</Alert>;
  if (!data) return null;
  return data.kind === 'community' ? <CommunityDashboard data={data} /> : <OfficialDashboard data={data} />;
}
