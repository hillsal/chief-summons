import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Eye, EyeOff, KeyRound, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { Alert, Crest, Field } from '../../components/ui';

function AuthCard({ title, subtitle, children, icon }: { title: string; subtitle: ReactNode; children: ReactNode; icon: ReactNode }) {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-gradient-to-b from-forest-50 to-ivory px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <Crest className="mx-auto size-14" />
          <h1 className="mt-4 text-3xl font-bold text-forest-900">{title}</h1>
          <p className="mt-2 text-sm text-charcoal-600">{subtitle}</p>
        </div>
        <div className="card overflow-hidden">
          <div className="kente h-1.5" />
          <div className="p-6 sm:p-8">
            <div className="sr-only">{icon}</div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={show ? 'text' : 'password'} className="input pr-10" />
      <button type="button" onClick={() => setShow(!show)} className="absolute inset-y-0 right-0 px-3 text-charcoal-400 hover:text-charcoal-700" aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const from = (loc.state as { from?: string } | null)?.from ?? '/app';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      nav(from, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Welcome back" subtitle={<>Sign in to your account. New here? <Link to="/register" className="font-semibold text-forest-700 hover:underline">Create an account</Link></>} icon={<LogIn />}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <Field label="Email address"><input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></Field>
        <Field label="Password"><PasswordInput autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm font-medium text-forest-700 hover:underline">Forgot password?</Link>
        </div>
        <button className="btn-primary w-full py-3" disabled={busy}>
          <LogIn className="size-4" /> {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthCard>
  );
}

export function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ firstName: '', lastName: '', email: '', phone: '', address: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (f.password !== f.confirm) return setError('Passwords do not match');
    setBusy(true);
    try {
      const { confirm: _c, ...body } = f;
      await register(body);
      nav('/app', { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Create your account" subtitle={<>Already registered? <Link to="/login" className="font-semibold text-forest-700 hover:underline">Sign in</Link></>} icon={<UserPlus />}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {error && <div className="sm:col-span-2"><Alert>{error}</Alert></div>}
        <Field label="First name" required><input className="input" value={f.firstName} onChange={set('firstName')} required autoComplete="given-name" /></Field>
        <Field label="Last name" required><input className="input" value={f.lastName} onChange={set('lastName')} required autoComplete="family-name" /></Field>
        <div className="sm:col-span-2"><Field label="Email address" required><input className="input" type="email" value={f.email} onChange={set('email')} required autoComplete="email" /></Field></div>
        <div className="sm:col-span-2"><Field label="Phone number" required hint="Used for SMS and WhatsApp notifications"><input className="input" type="tel" value={f.phone} onChange={set('phone')} required placeholder="0244 000 000" autoComplete="tel" /></Field></div>
        <div className="sm:col-span-2"><Field label="Residential address"><input className="input" value={f.address} onChange={set('address')} autoComplete="street-address" /></Field></div>
        <Field label="Password" required hint="8+ characters, letters and numbers"><PasswordInput value={f.password} onChange={set('password')} required minLength={8} autoComplete="new-password" /></Field>
        <Field label="Confirm password" required><PasswordInput value={f.confirm} onChange={set('confirm')} required autoComplete="new-password" /></Field>
        <div className="sm:col-span-2">
          <button className="btn-primary w-full py-3" disabled={busy}><UserPlus className="size-4" /> {busy ? 'Creating account…' : 'Create account'}</button>
          <p className="mt-3 text-center text-xs text-charcoal-500">Your details are kept confidential and used only for palace matters.</p>
        </div>
      </form>
    </AuthCard>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await api.post('/auth/forgot-password', { email });
      setMsg(r.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthCard title="Forgot password" subtitle="Enter your email and we’ll send you a link to reset your password." icon={<KeyRound />}>
      {msg ? (
        <Alert kind="success">{msg}</Alert>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <Field label="Email address"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></Field>
          <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
        </form>
      )}
      <p className="mt-6 text-center text-sm"><Link to="/login" className="font-medium text-forest-700 hover:underline">Back to sign in</Link></p>
    </AuthCard>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const invite = params.get('invite') === '1';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setError('Passwords do not match');
    setBusy(true);
    setError('');
    try {
      await api.post('/auth/reset-password', { token, password });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthCard title={invite ? 'Set up your account' : 'Choose a new password'} subtitle={invite ? 'Welcome to the palace team. Choose a password to activate your account.' : 'Your new password must be at least 8 characters with letters and numbers.'} icon={<KeyRound />}>
      {done ? (
        <div className="space-y-4">
          <Alert kind="success">Your password has been set. You can now sign in.</Alert>
          <Link to="/login" className="btn-primary w-full">Sign in</Link>
        </div>
      ) : !token ? (
        <Alert>This link is missing its token. Request a new reset link.</Alert>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <Field label="New password"><PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" /></Field>
          <Field label="Confirm new password"><PasswordInput value={confirm} onChange={(e) => setConfirm(e.target.value)} required autoComplete="new-password" /></Field>
          <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
        </form>
      )}
    </AuthCard>
  );
}
