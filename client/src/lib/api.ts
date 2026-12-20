/** Fetch wrapper: attaches the access token, transparently refreshes on 401, normalises errors. */

let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let onSessionExpired: (() => void) | null = null;

export const setAccessToken = (t: string | null) => (accessToken = t);
export const setSessionExpiredHandler = (fn: () => void) => (onSessionExpired = fn);

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

export async function refreshAccessToken(): Promise<string | null> {
  refreshPromise ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .then(async (r) => {
      if (!r.ok || r.status === 204) return null;
      const data = await r.json();
      accessToken = data.accessToken;
      return data as never;
    })
    .catch(() => null)
    .finally(() => setTimeout(() => (refreshPromise = null), 0));
  return refreshPromise;
}

type Opts = { method?: string; body?: unknown; query?: Record<string, unknown>; raw?: boolean };

function buildUrl(path: string, query?: Record<string, unknown>) {
  const qs = new URLSearchParams();
  Object.entries(query ?? {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const s = qs.toString();
  return `/api${path}${s ? `?${s}` : ''}`;
}

export async function request<T = any>(path: string, opts: Opts = {}, retry = true): Promise<T> {
  const isForm = opts.body instanceof FormData;
  const res = await fetch(buildUrl(path, opts.query), {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    credentials: 'include',
    headers: {
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(opts.body && !isForm ? { 'Content-Type': 'application/json' } : {}),
    },
    body: isForm ? (opts.body as FormData) : opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return request<T>(path, opts, false);
    onSessionExpired?.();
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    let details: unknown;
    try {
      const data = await res.json();
      msg = data.error ?? msg;
      details = data.details;
    } catch {
      /* non-JSON */
    }
    throw new ApiError(res.status, msg, details);
  }
  if (opts.raw) return res as never;
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  get: <T = any>(path: string, query?: Record<string, unknown>) => request<T>(path, { query }),
  post: <T = any>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: body ?? {} }),
  patch: <T = any>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body }),
  put: <T = any>(path: string, body: unknown) => request<T>(path, { method: 'PUT', body }),
  del: <T = any>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: <T = any>(path: string, form: FormData) => request<T>(path, { method: 'POST', body: form }),
};

/** Downloads (or opens) an authenticated file such as a PDF or Excel report. */
export async function downloadFile(path: string, query?: Record<string, unknown>, opts: { open?: boolean; filename?: string } = {}) {
  const res = await request<Response>(path, { query, raw: true });
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  if (opts.open) {
    window.open(url, '_blank', 'noopener');
  } else {
    const cd = res.headers.get('content-disposition') ?? '';
    const name = opts.filename ?? decodeURIComponent(cd.match(/filename="?([^"]+)"?/)?.[1] ?? 'download');
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
