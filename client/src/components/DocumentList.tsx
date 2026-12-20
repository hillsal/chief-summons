import { useRef, useState } from 'react';
import { Download, Eye, FileText, Paperclip, Trash2, Upload } from 'lucide-react';
import { api, downloadFile } from '../lib/api';
import { fmtDateTime, fmtSize, humanize } from '../lib/format';
import type { DocumentRec } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { EmptyState, Modal, useAction, Field } from './ui';

export function DocumentList({ docs, target, canUpload, onChange }: { docs: DocumentRec[]; target: { caseId?: string; summonsId?: string }; canUpload: boolean; onChange: () => void }) {
  const { user, isOfficial } = useAuth();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState(isOfficial ? 'SUPPORTING' : 'EVIDENCE');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<FileList | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();

  const upload = async () => {
    if (!files?.length) return;
    const form = new FormData();
    Array.from(files).forEach((f) => form.append('files', f));
    if (target.caseId) form.append('caseId', target.caseId);
    if (target.summonsId) form.append('summonsId', target.summonsId);
    form.append('category', category);
    if (description) form.append('description', description);
    const ok = await run(() => api.upload('/documents', form), 'Documents uploaded');
    if (ok) {
      setOpen(false);
      setFiles(null);
      setDescription('');
      onChange();
    }
  };

  return (
    <div>
      {canUpload && (
        <div className="mb-4 flex justify-end">
          <button className="btn-outline" onClick={() => setOpen(true)}><Upload className="size-4" /> Upload documents</button>
        </div>
      )}
      {docs.length === 0 ? (
        <EmptyState title="No documents" text="Evidence and supporting documents will appear here." />
      ) : (
        <ul className="divide-y divide-charcoal-100 rounded-lg border border-charcoal-200">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <FileText className="size-5 shrink-0 text-forest-700" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{d.originalName}</p>
                <p className="text-xs text-charcoal-500">
                  {humanize(d.category)} · {fmtSize(d.size)} · {d.uploadedBy.firstName} {d.uploadedBy.lastName} · {fmtDateTime(d.createdAt)}
                </p>
                {d.description && <p className="text-xs text-charcoal-600">{d.description}</p>}
              </div>
              <div className="flex gap-1">
                {/^(image\/|application\/pdf)/.test(d.mimeType) && (
                  <button className="btn-ghost btn-sm" onClick={() => run(() => downloadFile(`/documents/${d.id}/download`, { inline: 1 }, { open: true }))} aria-label={`View ${d.originalName}`}><Eye className="size-4" /></button>
                )}
                <button className="btn-ghost btn-sm" onClick={() => run(() => downloadFile(`/documents/${d.id}/download`))} aria-label={`Download ${d.originalName}`}><Download className="size-4" /></button>
                {(d.uploadedById === user!.id || user!.role === 'CHIEF' || user!.role === 'SUPER_ADMIN') && (
                  <button
                    className="btn-ghost btn-sm text-red-700"
                    aria-label={`Delete ${d.originalName}`}
                    onClick={async () => {
                      if (confirm(`Delete ${d.originalName}?`) && (await run(() => api.del(`/documents/${d.id}`), 'Document deleted'))) onChange();
                    }}
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Upload documents">
        <div className="space-y-4">
          <button type="button" onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-charcoal-300 px-4 py-8 text-sm text-charcoal-600 hover:border-forest-600 hover:bg-forest-50">
            <Paperclip className="size-6 text-forest-700" />
            {files?.length ? `${files.length} file(s) selected: ${Array.from(files).map((f) => f.name).join(', ')}` : 'Choose up to 5 files (PDF, images, Word, audio, video · max 10 MB each)'}
          </button>
          <input ref={input} type="file" multiple hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.mp3,.m4a,.mp4,.txt" onChange={(e) => setFiles(e.target.files)} />
          <Field label="Category">
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="EVIDENCE">Evidence</option>
              <option value="SUPPORTING">Supporting document</option>
              <option value="STATEMENT">Written statement</option>
              {isOfficial && <option value="OFFICIAL">Official palace document (visible to the complainant)</option>}
              <option value="OTHER">Other</option>
            </select>
          </Field>
          <Field label="Description"><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} placeholder="e.g. Photo of the destroyed boundary marker" /></Field>
          <div className="flex justify-end gap-2">
            <button className="btn-outline" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn-primary" onClick={upload} disabled={busy || !files?.length}>{busy ? 'Uploading…' : 'Upload'}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function Timeline({ items }: { items: { id: string; description: string; createdAt: string; isInternal?: boolean; actor: { firstName: string; lastName: string } | null }[] }) {
  if (!items.length) return <EmptyState title="No history yet" />;
  return (
    <ol className="space-y-4 border-l-2 border-gold-300 pl-5">
      {items.map((a) => (
        <li key={a.id} className="relative">
          <span className={`absolute -left-[1.65rem] top-1 size-3 rounded-full ring-2 ring-white ${a.isInternal ? 'bg-charcoal-400' : 'bg-gold-500'}`} />
          <p className="text-sm text-charcoal-800">{a.description}</p>
          <p className="text-xs text-charcoal-500">
            {a.actor ? `${a.actor.firstName} ${a.actor.lastName} · ` : ''}
            {fmtDateTime(a.createdAt)}
            {a.isInternal && <span className="ml-1 rounded bg-charcoal-100 px-1.5 py-0.5 text-[10px] uppercase">internal</span>}
          </p>
        </li>
      ))}
    </ol>
  );
}
