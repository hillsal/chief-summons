import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Crest } from './ui';

const links = [
  { to: '/#about', label: 'About' },
  { to: '/#services', label: 'Services' },
  { to: '/track', label: 'Track a case' },
  { to: '/verify', label: 'Verify summons' },
  { to: '/#contact', label: 'Contact' },
];

export default function PublicLayout() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-forest-900/40 bg-forest-800 text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <Crest />
            <span className="leading-tight">
              <span className="block font-display text-lg font-bold text-gold-400">Chief Summons</span>
              <span className="block text-[11px] uppercase tracking-[0.18em] text-forest-100">Management System</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-1 lg:flex">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} className="rounded-md px-3 py-2 text-sm text-forest-50 hover:bg-forest-700 hover:text-white">
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-2 lg:flex">
            {user ? (
              <Link to="/app" className="btn-gold">Go to dashboard</Link>
            ) : (
              <>
                <Link to="/login" className="btn text-white hover:bg-forest-700">Sign in</Link>
                <Link to="/register" className="btn-gold">Create account</Link>
              </>
            )}
          </div>
          <button className="rounded-md p-2 lg:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu" aria-expanded={open}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
        <div className="kente h-1.5" />
        {open && (
          <nav className="border-t border-forest-700 px-4 pb-4 pt-2 lg:hidden">
            {links.map((l) => (
              <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="block rounded-md px-3 py-3 text-forest-50 hover:bg-forest-700">
                {l.label}
              </Link>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-2">
              {user ? (
                <Link to="/app" className="btn-gold col-span-2" onClick={() => setOpen(false)}>Go to dashboard</Link>
              ) : (
                <>
                  <Link to="/login" className="btn border border-forest-600 text-white" onClick={() => setOpen(false)}>Sign in</Link>
                  <Link to="/register" className="btn-gold" onClick={() => setOpen(false)}>Register</Link>
                </>
              )}
            </div>
          </nav>
        )}
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="bg-charcoal-900 text-charcoal-300">
        <div className="kente h-1.5" />
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2.5">
              <Crest className="size-8" />
              <span className="font-display text-lg font-bold text-gold-400">Chief Summons</span>
            </div>
            <p className="mt-3 text-sm leading-relaxed">Bringing the palace closer to the people: complaints, summons, hearings and official communication, online.</p>
          </div>
          <div>
            <h3 className="font-sans text-sm font-semibold uppercase tracking-wider text-white">Services</h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/app/cases/new" className="hover:text-gold-400">Submit a complaint</Link></li>
              <li><Link to="/app/cases/new?type=SUMMONS_REQUEST" className="hover:text-gold-400">Request a summons</Link></li>
              <li><Link to="/track" className="hover:text-gold-400">Track a case</Link></li>
              <li><Link to="/verify" className="hover:text-gold-400">Verify a summons</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="font-sans text-sm font-semibold uppercase tracking-wider text-white">Your information is protected</h3>
            <p className="mt-3 text-sm leading-relaxed">Case records are confidential, encrypted, and visible only to you and authorised palace officials. Every administrative action is logged.</p>
          </div>
        </div>
        <div className="border-t border-charcoal-800 py-4 text-center text-xs text-charcoal-400">© {new Date().getFullYear()} Chief Summons Management System</div>
      </footer>
    </div>
  );
}
