import { useState, type FormEvent } from 'react';
import { Building2, Pencil, Plus } from 'lucide-react';
import { api } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import type { Palace } from '../../lib/types';
import { Badge, Field, Modal, PageHeader, PageLoader, useAction } from '../../components/ui';

const EMPTY = { name: '', code: '', traditionalArea: '', region: '', address: '', phone: '', email: '', description: '', isActive: true };

export default function Palaces() {
  const { data, loading, reload } = useApi<Palace[]>('/palaces');
  const [form, setForm] = useState<(typeof EMPTY & { id?: string }) | null>(null);
  const { busy, run } = useAction();

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const { id, ...body } = form;
    const ok = id ? await run(() => api.patch(`/palaces/${id}`, { ...body, code: undefined }), 'Palace updated') : await run(() => api.post('/palaces', body), 'Palace created');
    if (ok) {
      setForm(null);
      void reload();
    }
  };
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form!, [k]: e.target.value });

  return (
    <>
      <PageHeader title="Palaces" subtitle="Traditional authorities using the platform" actions={<button className="btn-primary" onClick={() => setForm({ ...EMPTY })}><Plus className="size-4" /> Add palace</button>} />
      {loading && !data ? (
        <PageLoader />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data?.map((p) => (
            <article key={p.id} className="card p-5">
              <div className="flex items-start gap-3">
                <span className="flex size-11 items-center justify-center rounded-xl bg-forest-800 text-gold-400"><Building2 className="size-5" /></span>
                <div className="flex-1">
                  <h2 className="font-sans text-lg font-semibold">{p.name}</h2>
                  <p className="text-sm text-charcoal-600">{p.traditionalArea} Traditional Area · {p.region}</p>
                  <p className="font-mono text-xs text-charcoal-500">Code: {p.code}</p>
                </div>
                {p.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Inactive</Badge>}
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-charcoal-100 pt-3 text-center">
                <div><dt className="text-[10px] uppercase text-charcoal-500">Officials</dt><dd className="font-semibold">{p._count?.users}</dd></div>
                <div><dt className="text-[10px] uppercase text-charcoal-500">Cases</dt><dd className="font-semibold">{p._count?.cases}</dd></div>
                <div><dt className="text-[10px] uppercase text-charcoal-500">Summons</dt><dd className="font-semibold">{p._count?.summons}</dd></div>
              </dl>
              <button className="btn-outline btn-sm mt-4" onClick={() => setForm({ ...EMPTY, ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v ?? ''])), isActive: p.isActive ?? true } as never)}>
                <Pencil className="size-4" /> Edit
              </button>
            </article>
          ))}
        </div>
      )}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit palace' : 'Add palace'} wide>
        {form && (
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <Field label="Palace name" required><input className="input" value={form.name} onChange={set('name')} required /></Field>
            <Field label="Short code" required hint="2–12 letters/digits, used in reference numbers. Cannot be changed later."><input className="input uppercase" value={form.code} onChange={set('code')} required disabled={!!form.id} pattern="[A-Za-z0-9]{2,12}" /></Field>
            <Field label="Traditional area" required><input className="input" value={form.traditionalArea} onChange={set('traditionalArea')} required /></Field>
            <Field label="Region" required><input className="input" value={form.region} onChange={set('region')} required /></Field>
            <Field label="Address"><input className="input" value={form.address} onChange={set('address')} /></Field>
            <Field label="Phone"><input className="input" value={form.phone} onChange={set('phone')} /></Field>
            <div className="sm:col-span-2"><Field label="Email"><input className="input" type="email" value={form.email} onChange={set('email')} /></Field></div>
            <div className="sm:col-span-2"><Field label="Description"><textarea className="input" value={form.description} onChange={set('description')} /></Field></div>
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="accent-forest-700" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active (visible to the public and accepting cases)</label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button type="button" className="btn-outline" onClick={() => setForm(null)}>Cancel</button>
              <button className="btn-primary" disabled={busy}>Save palace</button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
