import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, refreshAccessToken, setAccessToken, setSessionExpiredHandler } from '../lib/api';
import type { Permission, User } from '../lib/types';

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (data: Record<string, unknown>) => Promise<User>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
  can: (p: Permission) => boolean;
  isOfficial: boolean;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const applySession = (data: { accessToken: string; user: User }) => {
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  };

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setAccessToken(null);
      setUser(null);
    });
    // Restore session from the httpOnly refresh cookie.
    refreshAccessToken()
      .then((data) => data && applySession(data as never))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => applySession(await api.post('/auth/login', { email, password })), []);
  const register = useCallback(async (body: Record<string, unknown>) => applySession(await api.post('/auth/register', body)), []);
  const logout = useCallback(async () => {
    await api.post('/auth/logout').catch(() => undefined);
    setAccessToken(null);
    setUser(null);
  }, []);
  const reload = useCallback(async () => setUser(await api.get('/auth/me')), []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      login,
      register,
      logout,
      reload,
      isOfficial: !!user && user.role !== 'COMMUNITY_MEMBER',
      can: (p) => !!user && (user.role === 'SUPER_ADMIN' || user.role === 'CHIEF' || (user.role === 'PALACE_STAFF' && user.permissions.includes(p))),
    }),
    [user, loading, login, register, logout, reload],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
