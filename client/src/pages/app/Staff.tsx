import { useState, type FormEvent } from 'react';
import { Activity, Crown, KeyRound, Plus, ShieldCheck, UserX, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { usePalaces } from '../../lib/usePalaces';
import { PERMISSIONS, fmtDateTime, humanize } from '../../lib/format';
import type { Permission } from '../../lib/types';
import { Alert, Badge, EmptyState, Field, Modal, PageHeader, PageLoader, useAction } from '../../components/ui';

const DEFAULT_PERMS: Permission[] = ['CASE_REGISTER', 'CASE_MANAGE', 'SUMMONS_PREPARE', 'HEARING_MANAGE'];

function PermissionEditor({ value, onChange, canDelegateIssue }: { value: Permission[]; onChange: (p: Permission[]) => void; canDelegateIssue: boolean }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {(Object.keys(PERMISSIONS) as Permission[]).map((p) => {
        const locked = p === 'SUMMONS_ISSUE' && !canDelegateIssue;
        return (
          <label key={p} className={`flex items-start gap-3 rounded-lg border p-3 text-sm ${value.includes(p) ? 'border-forest-600 bg-forest-50' : 'border-charcoal-200'} ${locked ? 'opacity-60' : 'cursor-pointer'} ${p === 'SUMMONS_ISSUE' ? 'sm:col-span-2 border-gold-400' : ''}`}>
            <input type="checkbox" className="mt-0.5 accent-forest-700" disabled={locked} checked={value.includes(p)} onChange={(e) => onChange(e.target.checked ? [...value, p] : value.filter((x) => x !== p))} />
            <span>
              <span className="flex items-center gap-1 font-medium">{p === 'SUMMONS_ISSUE' && <Crown className="size-3.5 text-gold-600" />}{PERMISSIONS[p].label}</span>
              <span className="block text-xs text-charcoal-500">{PERMISSIONS[p].help}{locked ? '. Only a chief can delegate this.' : ''}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

export default function Staff() {
  const { user } = useAuth();
  const isAdmin = user!.role === 'SUPER_ADMIN';
  const palaces = usePalaces();
  const [palaceId, setPalaceId] = useState('');
  const { data, loading, error, reload } = useApi<any[]>('/staff', { palaceId: isAdmin ? palaceId : undefined });
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [activityFor, setActivityFor] = useState<any>(null);
  const [invite, setInvite] = useState<string | null>(null);
  const { busy, run } = useAction();
  const canDelegate = user!.role !== 'PALACE_STAFF';

  const [f, setF] = useState({ firstName: '', lastName: '', email: '', phone: '', staffTitle: '', role: 'PALACE_STAFF', palaceId: '', permissions: DEFAULT_PERMS });
  const create = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(() => api.post('/staff', { ...f, phone: f.phone || undefined, palaceId: isAdmin ? f.palaceId : undefined, permissions: f.role === 'CHIEF' ? undefined : f.permissions }), 'Account created and invitation sent');
    if (r) {
      setCreating(false);
      setInvite(r.inviteLink);
      setF({ ...f, firstName: '', lastName: '', email: '', phone: '', staffTitle: '' });
      void reload();
    }
  };

  return (
    <>
      <PageHeader
        title="Staff & permissions"
        subtitle={isAdmin ? 'Chiefs and palace staff across all palaces' : `Officials of ${user!.palace?.name}`}
        actions={<button className="btn-primary" onClick={() => setCreating(true)}><Plus className="size-4" /> {isAdmin ? 'Register chief or staff' : 'Register staff'}</button>}
      />
      {invite && <div className="mb-4"><Alert kind="success">Invitation link (development mode only, normally emailed): <a href={invite} className="break-all font-mono text-xs underline">{invite}</a></Alert></div>}
      {isAdmin && (
        <select className="input mb-4 sm:w-72" value={palaceId} onChange={(e) => setPalaceId(e.target.value)} aria-label="Filter by palace">
          <option value="">All palaces</option>
          {palaces.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}
      {error && <Alert>{error}</Alert>}
      {loading && !data ? (
        <PageLoader />
      ) : !data?.length ? (
        <div className="card"><EmptyState title="No staff registered" /></div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((s) => (
            <article key={s.id} className={`card flex flex-col p-5 ${s.isActive ? '' : 'opacity-60'}`}>
              <div className="flex items-start gap-3">
                <span className={`flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-bold ${s.role === 'CHIEF' ? 'bg-gold-500 text-charcoal-900' : 'bg-forest-800 text-gold-400'}`}>{s.firstName[0]}{s.lastName[0]}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{s.fullName}</p>
                  <p className="text-sm text-charcoal-600">{s.staffTitle ?? humanize(s.role)}</p>
                  <p className="truncate text-xs text-charcoal-500">{s.email}</p>
                  {isAdmin && <p className="text-xs text-charcoal-500">{s.palace?.name}</p>}
                </div>
                {s.role === 'CHIEF' ? <Badge tone="gold"><Crown className="size-3" /> Chief</Badge> : !s.isActive && <Badge tone="red">Inactive</Badge>}
              </div>
              <div className="mt-4 flex flex-wrap gap-1">
                {s.role === 'CHIEF' ? (
                  <span className="text-xs text-charcoal-500">Full authority within the palace</span>
                ) : s.permissions.length ? (
                  s.permissions.map((p: Permission) => <Badge key={p} tone={p === 'SUMMONS_ISSUE' ? 'gold' : 'green'}>{PERMISSIONS[p].label.replace(' (delegated authority)', '')}</Badge>)
                ) : (
                  <span className="text-xs text-charcoal-500">No permissions</span>
                )}
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-charcoal-100 pt-3 text-center">
                <div><dt className="text-[10px] uppercase text-charcoal-500">Cases</dt><dd className="font-semibold tabular-nums">{s._count.casesAssigned}</dd></div>
                <div><dt className="text-[10px] uppercase text-charcoal-500">Prepared</dt><dd className="font-semibold tabular-nums">{s._count.summonsPrepared}</dd></div>
                <div><dt className="text-[10px] uppercase text-charcoal-500">Issued</dt><dd className="font-semibold tabular-nums">{s._count.summonsIssued}</dd></div>
              </dl>
              <p className="mt-2 text-xs text-charcoal-500">Last login: {fmtDateTime(s.lastLoginAt)}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {s.role !== 'CHIEF' && <button className="btn-outline btn-sm" onClick={() => setEditing({ ...s })}><KeyRound className="size-4" /> Permissions</button>}
                <button className="btn-outline btn-sm" onClick={() => setActivityFor(s)}><Activity className="size-4" /> Activity</button>
                {s.id !== user!.id && (s.role !== 'CHIEF' || isAdmin) && (
                  <button className="btn-ghost btn-sm" onClick={async () => (await run(() => api.patch(`/staff/${s.id}`, { isActive: !s.isActive }), s.isActive ? 'Account deactivated' : 'Account reactivated')) && reload()}>
                    {s.isActive ? <><UserX className="size-4" /> Deactivate</> : <><UserCheck className="size-4" /> Reactivate</>}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title={isAdmin ? 'Register chief or staff' : 'Register palace staff'} wide>
        <form onSubmit={create} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {isAdmin && (
              <>
                <Field label="Palace" required>
                  <select className="input" value={f.palaceId} onChange={(e) => setF({ ...f, palaceId: e.target.value })} required>
                    <option value="">Select…</option>
                    {palaces.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </Field>
                <Field label="Role" required>
                  <select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
                    <option value="PALACE_STAFF">Palace staff</option>
                    <option value="CHIEF">Chief</option>
                  </select>
                </Field>
              </>
            )}
            <Field label="First name" required><input className="input" value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} required /></Field>
            <Field label="Last name" required><input className="input" value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} required /></Field>
            <Field label="Email" required><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field>
            <Field label="Phone"><input className="input" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
            <div className="sm:col-span-2">
              <Field label="Title / office" required hint="e.g. Palace Secretary, Okyeame (Linguist), Registry Clerk, Nkwantahene">
                <input className="input" value={f.staffTitle} onChange={(e) => setF({ ...f, staffTitle: e.target.value })} required minLength={2} />
              </Field>
            </div>
          </div>
          {f.role !== 'CHIEF' && (
            <div>
              <p className="label">Permissions</p>
              <PermissionEditor value={f.permissions} onChange={(p) => setF({ ...f, permissions: p })} canDelegateIssue={canDelegate} />
            </div>
          )}
          <p className="flex items-center gap-1.5 text-xs text-charcoal-500"><ShieldCheck className="size-4" /> The new official receives a one-time link to set their own password.</p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-outline" onClick={() => setCreating(false)}>Cancel</button>
            <button className="btn-primary" disabled={busy}>Create account</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={`Permissions: ${editing?.fullName ?? ''}`} wide>
        {editing && (
          <div className="space-y-4">
            <Field label="Title / office"><input className="input" value={editing.staffTitle ?? ''} onChange={(e) => setEditing({ ...editing, staffTitle: e.target.value })} /></Field>
            <PermissionEditor value={editing.permissions} onChange={(p) => setEditing({ ...editing, permissions: p })} canDelegateIssue={canDelegate} />
            <div className="flex justify-end gap-2">
              <button className="btn-outline" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn-primary" disabled={busy} onClick={async () => (await run(() => api.patch(`/staff/${editing.id}`, { permissions: editing.permissions, staffTitle: editing.staffTitle || undefined }), 'Permissions updated')) && (setEditing(null), reload())}>
                Save permissions
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!activityFor} onClose={() => setActivityFor(null)} title={`Activity: ${activityFor?.fullName ?? ''}`} wide>
        {activityFor && <StaffActivity id={activityFor.id} />}
      </Modal>
    </>
  );
}

function StaffActivity({ id }: { id: string }) {
  const { data, loading } = useApi<any>(`/staff/${id}/activity`, { pageSize: 50 });
  if (loading) return <PageLoader />;
  if (!data?.items.length) return <EmptyState title="No recorded activity" />;
  return (
    <ul className="divide-y divide-charcoal-100 text-sm">
      {data.items.map((l: any) => (
        <li key={l.id} className="flex justify-between gap-3 py-2">
          <span><span className="font-medium">{humanize(l.action)}</span> <span className="text-charcoal-500">{l.entityType}</span></span>
          <span className="shrink-0 text-xs text-charcoal-500">{fmtDateTime(l.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
}
