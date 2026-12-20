import { useState, type FormEvent } from 'react';
import { KeyRound, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { ROLE_LABEL, fmtDateTime } from '../../lib/format';
import { Badge, DetailItem, Field, PageHeader, useAction } from '../../components/ui';

export default function Profile() {
  const { user, reload } = useAuth();
  const [f, setF] = useState({
    firstName: user!.firstName, lastName: user!.lastName, phone: user!.phone ?? '', address: user!.address ?? '', nationalId: '',
    notifyEmail: user!.notifyEmail, notifySms: user!.notifySms, notifyWhatsapp: user!.notifyWhatsapp,
  });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const { busy, run } = useAction();

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const { nationalId, ...rest } = f;
    if (await run(() => api.patch('/profile', { ...rest, ...(nationalId ? { nationalId } : {}) }), 'Profile updated')) {
      setF({ ...f, nationalId: '' });
      void reload();
    }
  };
  const changePw = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return void run(async () => { throw new Error('New passwords do not match'); });
    if (await run(() => api.post('/auth/change-password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword }), 'Password changed')) setPw({ currentPassword: '', newPassword: '', confirm: '' });
  };

  return (
    <>
      <PageHeader title="My profile" subtitle="Manage your personal details, notification preferences and password" />
      <div className="grid gap-6 lg:grid-cols-3">
        <aside className="card h-fit p-5">
          <div className="flex items-center gap-3">
            <span className="flex size-14 items-center justify-center rounded-full bg-forest-800 text-lg font-bold text-gold-400">{user!.firstName[0]}{user!.lastName[0]}</span>
            <div>
              <p className="font-semibold">{user!.fullName}</p>
              <Badge tone="gold">{user!.staffTitle ?? ROLE_LABEL[user!.role]}</Badge>
            </div>
          </div>
          <dl className="mt-5 space-y-3">
            <DetailItem label="Email">{user!.email}</DetailItem>
            {user!.palace && <DetailItem label="Palace">{user!.palace.name}</DetailItem>}
            <DetailItem label="National ID">{user!.nationalIdMasked ?? 'Not provided'}</DetailItem>
            <DetailItem label="Last sign-in">{fmtDateTime(user!.lastLoginAt)}</DetailItem>
          </dl>
        </aside>
        <div className="space-y-6 lg:col-span-2">
          <form onSubmit={save} className="card p-5 sm:p-6">
            <h2 className="mb-4 font-sans text-base font-semibold">Personal details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name"><input className="input" value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} required /></Field>
              <Field label="Last name"><input className="input" value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} required /></Field>
              <Field label="Phone"><input className="input" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
              <Field label="National ID (Ghana Card)" hint="Stored encrypted; only the last 4 characters are shown"><input className="input" value={f.nationalId} onChange={(e) => setF({ ...f, nationalId: e.target.value })} placeholder={user!.nationalIdMasked ?? 'GHA-000000000-0'} /></Field>
              <div className="sm:col-span-2"><Field label="Address"><input className="input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field></div>
            </div>
            <h3 className="mb-2 mt-6 font-sans text-sm font-semibold">Notify me by</h3>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked disabled className="accent-forest-700" /> In-app (always)</label>
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-forest-700" checked={f.notifyEmail} onChange={(e) => setF({ ...f, notifyEmail: e.target.checked })} /> Email</label>
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-forest-700" checked={f.notifySms} onChange={(e) => setF({ ...f, notifySms: e.target.checked })} /> SMS</label>
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-forest-700" checked={f.notifyWhatsapp} onChange={(e) => setF({ ...f, notifyWhatsapp: e.target.checked })} /> WhatsApp</label>
            </div>
            <div className="mt-6 flex justify-end"><button className="btn-primary" disabled={busy}><Save className="size-4" /> Save changes</button></div>
          </form>
          <form onSubmit={changePw} className="card p-5 sm:p-6">
            <h2 className="mb-4 font-sans text-base font-semibold">Change password</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Current password"><input className="input" type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required autoComplete="current-password" /></Field>
              <Field label="New password"><input className="input" type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required minLength={8} autoComplete="new-password" /></Field>
              <Field label="Confirm new password"><input className="input" type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required autoComplete="new-password" /></Field>
            </div>
            <div className="mt-6 flex justify-end"><button className="btn-outline" disabled={busy}><KeyRound className="size-4" /> Update password</button></div>
          </form>
        </div>
      </div>
    </>
  );
}
