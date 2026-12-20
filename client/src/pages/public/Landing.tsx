import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  ArrowRight, BadgeCheck, Bell, CalendarCheck, FileSearch, FileText, Landmark, Lightbulb, Lock, MapPin, Phone, Mail, ScrollText, Send, ShieldCheck, Users,
} from 'lucide-react';
import { api } from '../../lib/api';
import type { Palace } from '../../lib/types';
import { Alert, Field } from '../../components/ui';

const services = [
  { icon: FileText, title: 'Submit a complaint', text: 'Report a grievance against an individual, a land, family or property dispute, or a community conflict.', to: '/app/cases/new', cta: 'Submit complaint' },
  { icon: ScrollText, title: 'Request a summons', text: 'Ask the chief to summon a person to answer to your matter at the palace.', to: '/app/cases/new?type=SUMMONS_REQUEST', cta: 'Request summons' },
  { icon: Users, title: 'Traditional mediation', text: 'Request the intervention of the chief and elders to settle a matter amicably.', to: '/app/cases/new?type=MEDIATION_REQUEST', cta: 'Request mediation' },
  { icon: FileSearch, title: 'Track a case', text: 'Follow the progress of your case with its reference number, with or without an account.', to: '/track', cta: 'Track now' },
  { icon: BadgeCheck, title: 'Verify a summons', text: 'Confirm that a summons you received was genuinely issued by the palace.', to: '/verify', cta: 'Verify summons' },
  { icon: Lightbulb, title: 'Recommend improvements', text: 'Suggest new services, community initiatives and better ways of running the palace.', to: '/app/recommendations?new=1', cta: 'Make a recommendation' },
];

const steps = [
  { icon: FileText, title: 'Submit online', text: 'Create an account and file your matter with supporting documents. You get a reference number immediately.' },
  { icon: ShieldCheck, title: 'Palace review', text: 'Palace officials review your matter and the chief decides how it will be handled.' },
  { icon: ScrollText, title: 'Summons & hearing', text: 'Official summons are issued and delivered by SMS, email and WhatsApp. Hearings are scheduled.' },
  { icon: Bell, title: 'Stay informed', text: 'Get notified at every step, acknowledge summons online and track your case to its resolution.' },
];

function QuickTrack() {
  const [ref, setRef] = useState('');
  const [contact, setContact] = useState('');
  const nav = useNavigate();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        nav(`/track?ref=${encodeURIComponent(ref.trim())}&contact=${encodeURIComponent(contact.trim())}`);
      }}
      className="rounded-2xl border border-gold-500/40 bg-forest-950/60 p-5 shadow-2xl backdrop-blur sm:p-6"
    >
      <div className="mb-4 flex items-center gap-2 text-gold-400">
        <FileSearch className="size-5" />
        <h2 className="font-display text-xl font-semibold text-white">Track a case</h2>
      </div>
      <label className="mb-1.5 block text-sm text-forest-100" htmlFor="qt-ref">Case reference number</label>
      <input id="qt-ref" className="input mb-3" placeholder="CSM-ABURASO-2026-000123" value={ref} onChange={(e) => setRef(e.target.value)} required />
      <label className="mb-1.5 block text-sm text-forest-100" htmlFor="qt-contact">Phone or email used when filing</label>
      <input id="qt-contact" className="input mb-4" placeholder="0244 000 000" value={contact} onChange={(e) => setContact(e.target.value)} required />
      <button className="btn-gold w-full">
        Check status <ArrowRight className="size-4" />
      </button>
    </form>
  );
}

function ContactSection({ palaces }: { palaces: Palace[] }) {
  const [form, setForm] = useState({ palaceId: '', name: '', email: '', phone: '', subject: '', message: '', website: '' });
  const [status, setStatus] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState('');
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setStatus('busy');
    try {
      await api.post('/public/contact', { ...form, palaceId: form.palaceId || null });
      setStatus('done');
    } catch (err) {
      setError((err as Error).message);
      setStatus('idle');
    }
  };

  return (
    <section id="contact" className="scroll-mt-20 bg-white py-16 sm:py-20">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-gold-700">Contact the palace</p>
          <h2 className="mt-2 text-3xl font-bold text-forest-900 sm:text-4xl">We are here to listen</h2>
          <p className="mt-4 text-charcoal-600">Send an enquiry, request an audience, or ask for guidance before filing a matter. Palace officials will respond by phone or email.</p>
          <div className="mt-8 space-y-4">
            {palaces.map((p) => (
              <div key={p.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <Landmark className="mt-0.5 size-5 shrink-0 text-gold-600" />
                  <div className="text-sm">
                    <p className="font-semibold text-forest-900">{p.name}</p>
                    <p className="text-charcoal-500">{p.traditionalArea} Traditional Area · {p.region}</p>
                    {p.address && <p className="mt-1 flex items-center gap-1.5 text-charcoal-600"><MapPin className="size-3.5" /> {p.address}</p>}
                    {p.phone && <p className="flex items-center gap-1.5 text-charcoal-600"><Phone className="size-3.5" /> {p.phone}</p>}
                    {p.email && <p className="flex items-center gap-1.5 text-charcoal-600"><Mail className="size-3.5" /> {p.email}</p>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="lg:col-span-3">
          <div className="card p-5 sm:p-8">
            {status === 'done' ? (
              <div className="py-10 text-center">
                <BadgeCheck className="mx-auto size-12 text-forest-600" />
                <h3 className="mt-3 text-2xl font-bold text-forest-900">Message sent</h3>
                <p className="mt-2 text-charcoal-600">Thank you. The palace will get back to you shortly.</p>
              </div>
            ) : (
              <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
                {error && <div className="sm:col-span-2"><Alert>{error}</Alert></div>}
                <div className="sm:col-span-2">
                  <Field label="Palace">
                    <select className="input" value={form.palaceId} onChange={set('palaceId')}>
                      <option value="">General enquiry</option>
                      {palaces.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </Field>
                </div>
                <Field label="Full name" required><input className="input" value={form.name} onChange={set('name')} required minLength={2} /></Field>
                <Field label="Phone"><input className="input" type="tel" value={form.phone} onChange={set('phone')} placeholder="0244 000 000" /></Field>
                <div className="sm:col-span-2"><Field label="Email"><input className="input" type="email" value={form.email} onChange={set('email')} /></Field></div>
                <div className="sm:col-span-2"><Field label="Subject" required><input className="input" value={form.subject} onChange={set('subject')} required minLength={3} /></Field></div>
                <div className="sm:col-span-2"><Field label="Message" required><textarea className="input min-h-32" value={form.message} onChange={set('message')} required minLength={10} /></Field></div>
                <input type="text" name="website" value={form.website} onChange={set('website')} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />
                <div className="sm:col-span-2">
                  <button className="btn-primary w-full sm:w-auto" disabled={status === 'busy'}>
                    <Send className="size-4" /> {status === 'busy' ? 'Sending…' : 'Send message'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Landing() {
  const [palaces, setPalaces] = useState<Palace[]>([]);
  const [stats, setStats] = useState<{ palaces: number; resolved: number; summons: number } | null>(null);
  const loc = useLocation();

  useEffect(() => {
    api.get('/public/palaces').then(setPalaces).catch(() => undefined);
    api.get('/public/stats').then(setStats).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (loc.hash) setTimeout(() => document.querySelector(loc.hash)?.scrollIntoView({ behavior: 'smooth' }), 50);
  }, [loc.hash]);

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-forest-800 text-white">
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #C9A227 1px, transparent 0)', backgroundSize: '28px 28px' }} />
        <div className="absolute -right-40 -top-40 size-[34rem] rounded-full bg-gold-500/10 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <p className="inline-flex items-center gap-2 rounded-full border border-gold-500/40 bg-forest-900/60 px-3 py-1 text-xs font-medium uppercase tracking-[0.2em] text-gold-300">
              <Landmark className="size-3.5" /> Akwaaba · Welcome
            </p>
            <h1 className="mt-5 text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">
              The palace, <span className="text-gold-400">at your service</span>, wherever you are.
            </h1>
            <p className="mt-5 max-w-2xl text-lg text-forest-100">
              Submit complaints and petitions, request the intervention of the chief, receive official summons and follow your case to resolution, without travelling to the palace.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/app/cases/new" className="btn-gold px-6 py-3 text-base">
                Submit a complaint <ArrowRight className="size-4" />
              </Link>
              <Link to="/app/cases/new?type=SUMMONS_REQUEST" className="btn border border-white/30 px-6 py-3 text-base text-white hover:bg-white/10">
                Request a summons
              </Link>
            </div>
            {stats && (
              <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-forest-600 pt-6">
                {[
                  ['Palaces online', stats.palaces],
                  ['Cases resolved', stats.resolved],
                  ['Summons issued', stats.summons],
                ].map(([k, v]) => (
                  <div key={k as string}>
                    <dt className="text-xs text-forest-200">{k}</dt>
                    <dd className="font-display text-3xl font-bold text-gold-400">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <div className="lg:col-span-2">
            <QuickTrack />
          </div>
        </div>
        <div className="kente h-2" />
      </section>

      {/* About */}
      <section id="about" className="scroll-mt-20 py-16 sm:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-gold-700">About the system</p>
            <h2 className="mt-2 text-3xl font-bold text-forest-900 sm:text-4xl">Tradition and authority, with modern accountability</h2>
            <p className="mt-4 text-charcoal-600 leading-relaxed">
              The Chief Summons Management System helps traditional authorities, chiefs, palace administrators and community members manage summons, disputes, complaints and hearings in one secure place.
            </p>
            <p className="mt-3 text-charcoal-600 leading-relaxed">
              Every summons carries a unique reference and a verification code. Only the chief or an officer the chief has delegated can issue one. Every action is recorded, so the process stays fair and transparent.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { icon: Lock, title: 'Confidential', text: 'Statements and sensitive records are encrypted. Only authorised officials can see your case.' },
              { icon: ShieldCheck, title: 'Authentic', text: 'Summons can be verified online by reference and verification code or QR scan.' },
              { icon: Bell, title: 'Always informed', text: 'Notifications by SMS, email, WhatsApp and in the app at every step.' },
              { icon: CalendarCheck, title: 'Fewer trips', text: 'File, respond, acknowledge and follow up from your phone.' },
            ].map((f) => (
              <div key={f.title} className="card p-5">
                <f.icon className="size-6 text-gold-600" />
                <h3 className="mt-3 font-sans font-semibold text-forest-900">{f.title}</h3>
                <p className="mt-1 text-sm text-charcoal-600">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="scroll-mt-20 bg-forest-50 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-gold-700">Services</p>
            <h2 className="mt-2 text-3xl font-bold text-forest-900 sm:text-4xl">What you can do online</h2>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => (
              <Link key={s.title} to={s.to} className="group card flex flex-col p-6 transition hover:-translate-y-0.5 hover:border-gold-400 hover:shadow-md">
                <span className="flex size-11 items-center justify-center rounded-xl bg-forest-800 text-gold-400">
                  <s.icon className="size-5" />
                </span>
                <h3 className="mt-4 font-sans text-lg font-semibold text-forest-900">{s.title}</h3>
                <p className="mt-2 flex-1 text-sm text-charcoal-600">{s.text}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-forest-700 group-hover:text-gold-700">
                  {s.cta} <ArrowRight className="size-4" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="text-center text-sm font-semibold uppercase tracking-[0.2em] text-gold-700">How it works</p>
          <h2 className="mt-2 text-center text-3xl font-bold text-forest-900 sm:text-4xl">From complaint to resolution</h2>
          <ol className="mt-12 grid gap-8 md:grid-cols-4">
            {steps.map((s, i) => (
              <li key={s.title} className="relative text-center">
                <span className="mx-auto flex size-14 items-center justify-center rounded-full border-2 border-gold-500 bg-white text-forest-800">
                  <s.icon className="size-6" />
                </span>
                <span className="mt-3 block text-xs font-bold uppercase tracking-wider text-gold-700">Step {i + 1}</span>
                <h3 className="mt-1 font-sans text-lg font-semibold text-forest-900">{s.title}</h3>
                <p className="mt-2 text-sm text-charcoal-600">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* CTA band */}
      <section className="bg-charcoal-900 py-14 text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 text-center sm:px-6 md:flex-row md:text-left">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">Ready to reach the palace?</h2>
            <p className="mt-2 text-charcoal-300">Create a free account to submit matters, respond to summons and receive notifications.</p>
          </div>
          <div className="flex gap-3">
            <Link to="/register" className="btn-gold px-6 py-3">Create account</Link>
            <Link to="/login" className="btn border border-charcoal-600 px-6 py-3 text-white hover:bg-charcoal-800">Sign in</Link>
          </div>
        </div>
      </section>

      <ContactSection palaces={palaces} />
    </>
  );
}
