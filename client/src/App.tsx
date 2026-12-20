import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { useAuth } from './context/AuthContext';
import type { Permission, Role } from './lib/types';
import { PageLoader } from './components/ui';
import PublicLayout from './components/PublicLayout';
import AppLayout from './components/AppLayout';
import Landing from './pages/public/Landing';
import { Login, Register, ForgotPassword, ResetPassword } from './pages/public/Auth';
import { TrackCase, VerifySummons } from './pages/public/PublicServices';

const Dashboard = lazy(() => import('./pages/app/Dashboard'));
const CaseList = lazy(() => import('./pages/app/CaseList'));
const CaseNew = lazy(() => import('./pages/app/CaseNew'));
const CaseDetail = lazy(() => import('./pages/app/CaseDetail'));
const SummonsList = lazy(() => import('./pages/app/SummonsList'));
const SummonsForm = lazy(() => import('./pages/app/SummonsForm'));
const SummonsDetail = lazy(() => import('./pages/app/SummonsDetail'));
const Hearings = lazy(() => import('./pages/app/Hearings'));
const Recommendations = lazy(() => import('./pages/app/Recommendations'));
const RecommendationDetail = lazy(() => import('./pages/app/RecommendationDetail'));
const Notifications = lazy(() => import('./pages/app/Notifications'));
const Staff = lazy(() => import('./pages/app/Staff'));
const Palaces = lazy(() => import('./pages/app/Palaces'));
const Users = lazy(() => import('./pages/app/Users'));
const Reports = lazy(() => import('./pages/app/Reports'));
const AuditLogs = lazy(() => import('./pages/app/AuditLogs'));
const Messages = lazy(() => import('./pages/app/Messages'));
const Settings = lazy(() => import('./pages/app/Settings'));
const Profile = lazy(() => import('./pages/app/Profile'));

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  return <>{children}</>;
}

function Guard({ roles, perm, children }: { roles?: Role[]; perm?: Permission; children: ReactNode }) {
  const { user, can } = useAuth();
  if (roles && !roles.includes(user!.role)) return <Navigate to="/app" replace />;
  if (perm && !can(perm)) return <Navigate to="/app" replace />;
  return <>{children}</>;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  return user ? <Navigate to="/app" replace /> : <>{children}</>;
}

const OFFICIALS: Role[] = ['SUPER_ADMIN', 'CHIEF', 'PALACE_STAFF'];

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Landing />} />
          <Route path="track" element={<TrackCase />} />
          <Route path="verify" element={<VerifySummons />} />
          <Route path="login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="register" element={<GuestOnly><Register /></GuestOnly>} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="reset-password" element={<ResetPassword />} />
        </Route>

        <Route path="app" element={<RequireAuth><AppLayout /></RequireAuth>}>
          <Route index element={<Dashboard />} />
          <Route path="cases" element={<CaseList />} />
          <Route path="cases/new" element={<CaseNew />} />
          <Route path="cases/:id" element={<CaseDetail />} />
          <Route path="summons" element={<SummonsList />} />
          <Route path="summons/new" element={<Guard perm="SUMMONS_PREPARE"><SummonsForm /></Guard>} />
          <Route path="summons/:id" element={<SummonsDetail />} />
          <Route path="summons/:id/edit" element={<Guard perm="SUMMONS_PREPARE"><SummonsForm /></Guard>} />
          <Route path="hearings" element={<Hearings />} />
          <Route path="recommendations" element={<Recommendations />} />
          <Route path="recommendations/:id" element={<RecommendationDetail />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="staff" element={<Guard perm="STAFF_MANAGE"><Staff /></Guard>} />
          <Route path="palaces" element={<Guard roles={['SUPER_ADMIN']}><Palaces /></Guard>} />
          <Route path="users" element={<Guard roles={['SUPER_ADMIN']}><Users /></Guard>} />
          <Route path="reports" element={<Guard perm="REPORTS_VIEW"><Reports /></Guard>} />
          <Route path="audit" element={<Guard roles={['SUPER_ADMIN', 'CHIEF']}><AuditLogs /></Guard>} />
          <Route path="messages" element={<Guard roles={OFFICIALS}><Messages /></Guard>} />
          <Route path="settings" element={<Guard roles={['SUPER_ADMIN']}><Settings /></Guard>} />
          <Route path="profile" element={<Profile />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
