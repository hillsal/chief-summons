import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Inbox, Loader2, X } from 'lucide-react';
import { humanize } from '../lib/format';

// ───────── Status badge (colour always paired with text) ─────────
const TONE: Record<string, string> = {
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  blue: 'bg-blue-50 text-blue-800 ring-blue-600/25',
  indigo: 'bg-indigo-50 text-indigo-800 ring-indigo-600/25',
  green: 'bg-forest-50 text-forest-800 ring-forest-600/25',
  purple: 'bg-purple-50 text-purple-800 ring-purple-600/25',
  red: 'bg-red-50 text-red-800 ring-red-600/25',
  gray: 'bg-charcoal-100 text-charcoal-700 ring-charcoal-500/25',
  gold: 'bg-gold-100 text-gold-800 ring-gold-600/30',
};
const STATUS_TONE: Record<string, keyof typeof TONE> = {
  PENDING: 'amber', SUBMITTED: 'amber', UNDER_REVIEW: 'gold', NEW: 'amber',
  ISSUED: 'blue', ACCEPTED: 'blue', SCHEDULED: 'blue', HEARING_SCHEDULED: 'blue', READ: 'blue',
  DELIVERED: 'indigo', IN_MEDIATION: 'indigo', ADJOURNED: 'indigo',
  ACKNOWLEDGED: 'green', RESOLVED: 'green', APPROVED: 'green', HELD: 'green', IMPLEMENTED: 'green', SENT: 'green', RESPONDED: 'green',
  RESCHEDULED: 'purple',
  REJECTED: 'red', FAILED: 'red', CANCELLED: 'red', URGENT: 'red',
  CLOSED: 'gray', ARCHIVED: 'gray', SKIPPED: 'gray', LOW: 'gray', NORMAL: 'gray',
  HIGH: 'amber',
};

export function Badge({ children, tone = 'gray' }: { children: ReactNode; tone?: keyof typeof TONE }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE[tone]}`}>{children}</span>;
}
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={STATUS_TONE[status] ?? 'gray'}>{humanize(status)}</Badge>;

// ───────── Feedback ─────────
export const Spinner = ({ className = 'size-5' }: { className?: string }) => <Loader2 className={`animate-spin text-forest-700 ${className}`} aria-label="Loading" />;

export function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner className="size-8" />
    </div>
  );
}

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'success' | 'info'; children: ReactNode }) {
  const styles = { error: 'bg-red-50 text-red-800 border-red-200', success: 'bg-forest-50 text-forest-800 border-forest-200', info: 'bg-gold-50 text-gold-900 border-gold-200' }[kind];
  const Icon = kind === 'success' ? CheckCircle2 : AlertCircle;
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${styles}`}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 rounded-full bg-gold-100 p-3 text-gold-700">
        <Inbox className="size-6" />
      </div>
      <h3 className="font-sans text-base font-semibold text-charcoal-900">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-sm text-charcoal-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ───────── Layout helpers ─────────
export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold text-forest-900 sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-charcoal-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Field({ label, error, hint, children, required }: { label: string; error?: string; hint?: string; children: ReactNode; required?: boolean }) {
  return (
    <label className="block">
      <span className="label">
        {label}
        {required && <span className="text-red-700"> *</span>}
      </span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-charcoal-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-700">{error}</span>}
    </label>
  );
}

export function DetailItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-charcoal-500">{label}</dt>
      <dd className="mt-1 text-sm text-charcoal-900">{children || '—'}</dd>
    </div>
  );
}

export function Pagination({ page, totalPages, total, onPage }: { page: number; totalPages: number; total: number; onPage: (p: number) => void }) {
  if (total === 0) return null;
  return (
    <div className="flex items-center justify-between border-t border-charcoal-200 px-4 py-3 text-sm text-charcoal-600">
      <span>
        {total} record{total === 1 ? '' : 's'}
      </span>
      <div className="flex items-center gap-2">
        <button className="btn-outline btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="size-4" />
        </button>
        <span>
          Page {page} of {totalPages}
        </span>
        <button className="btn-outline btn-sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div role="tablist" className="flex min-w-max gap-1 border-b border-charcoal-200">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={value === t.id}
            onClick={() => onChange(t.id)}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${value === t.id ? 'border-gold-500 text-forest-800' : 'border-transparent text-charcoal-500 hover:text-charcoal-800'}`}
          >
            {t.label}
            {t.count !== undefined && <span className="ml-1.5 rounded-full bg-charcoal-100 px-1.5 py-0.5 text-xs text-charcoal-600">{t.count}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

// ───────── Modal ─────────
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal-900/50 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'}`}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-charcoal-200 bg-white px-5 py-4">
          <h2 className="text-lg font-semibold text-forest-900">{title}</h2>
          <button onClick={onClose} className="rounded-md p-1 text-charcoal-500 hover:bg-charcoal-100" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

// ───────── Toasts ─────────
type Toast = { id: number; kind: 'success' | 'error'; text: string };
const ToastCtx = createContext<(kind: Toast['kind'], text: string) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:items-end sm:px-6" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`pointer-events-auto flex max-w-sm items-start gap-2 rounded-lg px-4 py-3 text-sm text-white shadow-lg ${t.kind === 'success' ? 'bg-forest-800' : 'bg-red-700'}`}>
            {t.kind === 'success' ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-gold-300" /> : <AlertCircle className="mt-0.5 size-4 shrink-0" />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/** Runs an async action with loading state and toasts. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, success?: string): Promise<T | undefined> => {
      setBusy(true);
      try {
        const r = await fn();
        if (success) toast('success', success);
        return r;
      } catch (e) {
        toast('error', (e as Error).message);
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { busy, run };
}

export function Crest({ className = 'size-9' }: { className?: string }) {
  return <img src="/crest.svg" alt="" className={className} />;
}
