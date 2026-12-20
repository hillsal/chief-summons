import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import {
  Bell, BookOpenCheck, Building2, CalendarDays, ChevronDown, FileBarChart, FileText, Gavel, LayoutDashboard, Lightbulb, LogOut,
  Mail, Menu, ScrollText, Settings, ShieldCheck, User as UserIcon, UserCog, Users, X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { ROLE_LABEL, timeAgo } from '../lib/format';
import type { Permission, Role } from '../lib/types';
import { Crest } from './ui';

type NavItem = { to: string; label: string; icon: typeof Bell; roles?: Role[]; perm?: Permission; end?: boolean };

const OFFICIALS: Role[] = ['SUPER_ADMIN', 'CHIEF', 'PALACE_STAFF'];
const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Overview',
    items: [{ to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    section: 'Palace business',
    items: [
      { to: '/app/cases', label: 'Cases', icon: FileText },
      { to: '/app/summons', label: 'Summons', icon: ScrollText },
      { to: '/app/hearings', label: 'Hearings', icon: CalendarDays },
      { to: '/app/recommendations', label: 'Recommendations', icon: Lightbulb },
      { to: '/app/messages', label: 'Contact inbox', icon: Mail, roles: OFFICIALS },
    ],
  },
  {
    section: 'Administration',
    items: [
      { to: '/app/staff', label: 'Staff & permissions', icon: UserCog, perm: 'STAFF_MANAGE' },
      { to: '/app/palaces', label: 'Palaces', icon: Building2, roles: ['SUPER_ADMIN'] },
      { to: '/app/users', label: 'Users', icon: Users, roles: ['SUPER_ADMIN'] },
      { to: '/app/reports', label: 'Reports', icon: FileBarChart, perm: 'REPORTS_VIEW' },
      { to: '/app/audit', label: 'Audit logs', icon: ShieldCheck, roles: ['SUPER_ADMIN', 'CHIEF'] },
      { to: '/app/settings', label: 'System settings', icon: Settings, roles: ['SUPER_ADMIN'] },
    ],
  },
];

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ items: any[]; unreadCount: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  const loc = useLocation();

  const load = () => api.get('/notifications', { pageSize: 8 }).then(setData).catch(() => undefined);
  useEffect(() => {
    void load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [loc.pathname]);
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const openItem = async (n: any) => {
    if (!n.readAt) await api.post(`/notifications/${n.id}/read`).catch(() => undefined);
    setOpen(false);
    void load();
    if (n.link) nav(n.link);
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} className="relative rounded-full p-2 text-charcoal-600 hover:bg-charcoal-100" aria-label={`Notifications (${data?.unreadCount ?? 0} unread)`}>
        <Bell className="size-5" />
        {!!data?.unreadCount && (
          <span className="absolute right-0.5 top-0.5 flex min-w-4.5 items-center justify-center rounded-full bg-red-700 px-1 text-[10px] font-bold text-white">{data.unreadCount > 9 ? '9+' : data.unreadCount}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-charcoal-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-charcoal-200 px-4 py-3">
            <span className="font-semibold">Notifications</span>
            {!!data?.unreadCount && (
              <button className="text-xs font-medium text-forest-700 hover:underline" onClick={() => api.post('/notifications/read-all').then(load)}>
                Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-96 divide-y divide-charcoal-100 overflow-y-auto">
            {data?.items.length ? (
              data.items.map((n) => (
                <li key={n.id}>
                  <button onClick={() => openItem(n)} className={`block w-full px-4 py-3 text-left hover:bg-charcoal-50 ${n.readAt ? '' : 'bg-gold-50'}`}>
                    <div className="flex items-start gap-2">
                      {!n.readAt && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-gold-600" aria-label="Unread" />}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-charcoal-900">{n.title}</p>
                        <p className="line-clamp-2 text-xs text-charcoal-500">{n.body}</p>
                        <p className="mt-1 text-[11px] text-charcoal-400">{timeAgo(n.createdAt)}</p>
                      </div>
                    </div>
                  </button>
                </li>
              ))
            ) : (
              <li className="px-4 py-8 text-center text-sm text-charcoal-500">You’re all caught up.</li>
            )}
          </ul>
          <Link to="/app/notifications" onClick={() => setOpen(false)} className="block border-t border-charcoal-200 px-4 py-2.5 text-center text-sm font-medium text-forest-700 hover:bg-charcoal-50">
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  if (!user) return null;
  const initials = `${user.firstName[0]}${user.lastName[0]}`;
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-charcoal-100" aria-expanded={open}>
        <span className="flex size-8 items-center justify-center rounded-full bg-forest-800 text-xs font-bold text-gold-400">{initials}</span>
        <span className="hidden text-left sm:block">
          <span className="block max-w-40 truncate text-sm font-medium leading-tight">{user.fullName}</span>
          <span className="block text-xs leading-tight text-charcoal-500">{user.staffTitle ?? ROLE_LABEL[user.role]}</span>
        </span>
        <ChevronDown className="hidden size-4 text-charcoal-400 sm:block" />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-xl border border-charcoal-200 bg-white py-1 shadow-xl">
          <div className="border-b border-charcoal-100 px-4 py-2.5 text-xs text-charcoal-500">
            Signed in as <span className="block truncate font-medium text-charcoal-800">{user.email}</span>
          </div>
          <Link to="/app/profile" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-charcoal-50">
            <UserIcon className="size-4" /> My profile
          </Link>
          <button
            onClick={async () => {
              await logout();
              nav('/');
            }}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-red-700 hover:bg-red-50"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function AppLayout() {
  const { user, can } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setMobileOpen(false), [loc.pathname]);
  if (!user) return null;

  const visible = (i: NavItem) => (!i.roles || i.roles.includes(user.role)) && (!i.perm || can(i.perm));

  const sidebar = (
    <div className="flex h-full flex-col bg-forest-900 text-forest-50">
      <Link to="/" className="flex items-center gap-2.5 px-5 py-5">
        <Crest />
        <span className="leading-tight">
          <span className="block font-display text-lg font-bold text-gold-400">Chief Summons</span>
          <span className="block text-[10px] uppercase tracking-[0.2em] text-forest-200">Management System</span>
        </span>
      </Link>
      <div className="kente h-1" />
      {user.palace && (
        <div className="mx-3 mt-4 rounded-lg bg-forest-800/70 px-3 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-forest-300">Palace</p>
          <p className="truncate text-sm font-semibold text-gold-300">{user.palace.name}</p>
        </div>
      )}
      <nav className="mt-2 flex-1 overflow-y-auto px-3 pb-4">
        {NAV.map((sec) => {
          const items = sec.items.filter(visible);
          if (!items.length) return null;
          return (
            <div key={sec.section} className="mt-4">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-forest-300">{sec.section}</p>
              {items.map((i) => (
                <NavLink
                  key={i.to}
                  to={i.to}
                  end={i.end}
                  className={({ isActive }) =>
                    `relative my-0.5 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${isActive ? 'bg-forest-700 font-semibold text-white before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-r before:bg-gold-500' : 'text-forest-100 hover:bg-forest-800 hover:text-white'}`
                  }
                >
                  <i.icon className="size-4.5 shrink-0" />
                  {i.label}
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>
      <div className="border-t border-forest-800 px-5 py-4 text-xs text-forest-300">
        <BookOpenCheck className="mb-1 size-4 text-gold-500" />
        {ROLE_LABEL[user.role]} access
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-charcoal-900/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative h-full w-72 max-w-[85vw] shadow-2xl">
            <button className="absolute right-3 top-5 z-10 rounded-md p-1 text-forest-100" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X />
            </button>
            {sidebar}
          </aside>
        </div>
      )}
      <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-charcoal-200 bg-white/95 px-4 backdrop-blur sm:px-6">
        <button className="rounded-md p-2 text-charcoal-700 hover:bg-charcoal-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
          <Menu />
        </button>
        <div className="flex items-center gap-2 text-sm text-charcoal-500 lg:hidden">
          <Gavel className="size-4 text-gold-600" />
          <span className="font-display font-semibold text-forest-800">Chief Summons</span>
        </div>
        <div className="ml-auto flex items-center gap-1 sm:gap-3">
          <NotificationBell />
          <UserMenu />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        <Outlet />
      </main>
    </div>
  );
}
