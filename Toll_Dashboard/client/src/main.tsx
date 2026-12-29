import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { Provider } from 'react-redux';
import { AuthProvider, useAuth } from './lib/auth';
import { PageTransition } from './components/PageTransition';
import { store } from './store';
import './index.css';

// Code-split: every page is its own async chunk, downloaded on demand when
// the route is first visited. The initial HTML + auth shell stays small.
// `React.lazy` requires a default export, so we re-shape the named exports
// into default exports at import time.
const Dashboard       = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })));
const PlazaForm       = lazy(() => import('./pages/PlazaForm').then((m) => ({ default: m.PlazaForm })));
const Login           = lazy(() => import('./pages/Login').then((m) => ({ default: m.Login })));
const ForgotPassword  = lazy(() => import('./pages/ForgotPassword').then((m) => ({ default: m.ForgotPassword })));
const ResetPassword   = lazy(() => import('./pages/ResetPassword').then((m) => ({ default: m.ResetPassword })));
const AdminUsers      = lazy(() => import('./pages/AdminUsers').then((m) => ({ default: m.AdminUsers })));
const SiDashboard     = lazy(() => import('./pages/SiDashboard').then((m) => ({ default: m.SiDashboard })));
const AdminAuditLog   = lazy(() => import('./pages/AdminAuditLog').then((m) => ({ default: m.AdminAuditLog })));

function Protected({ children }: { children: React.ReactNode }) {
  const { me, loading } = useAuth();
  const location = useLocation();
  if (loading) return <RouteFallback />;
  if (!me) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <>{children}</>;
}

// Shared fallback for Suspense + Protected while the auth shell or a lazy
// chunk is settling. Matches the existing text + glass styling so the swap
// from fallback → page doesn't jump.
function RouteFallback() {
  return (
    <div className="min-h-[200px] flex items-center justify-center p-8 text-grey font-semibold">
      Loading…
    </div>
  );
}

function AnimatedRoutes() {
  const location = useLocation();
  return (
    // Suspense sits outside AnimatePresence so the first visit to a lazy
    // route shows the fallback briefly, then AnimatePresence runs its
    // normal transition when the real page element becomes available.
    <Suspense fallback={<RouteFallback />}>
      <AnimatePresence mode="wait" initial={false}>
        <Routes location={location} key={location.pathname}>
          <Route path="/login" element={<PageTransition><Login /></PageTransition>} />
          <Route path="/forgot-password" element={<PageTransition><ForgotPassword /></PageTransition>} />
          <Route path="/reset-password" element={<PageTransition><ResetPassword /></PageTransition>} />
          <Route path="/" element={<Protected><PageTransition><Dashboard /></PageTransition></Protected>} />
          <Route path="/plazas/new" element={<Protected><PageTransition><PlazaForm mode="new" /></PageTransition></Protected>} />
          <Route path="/plazas/:id/edit" element={<Protected><PageTransition><PlazaForm mode="edit" /></PageTransition></Protected>} />
          <Route path="/admin/users" element={<Protected><PageTransition><AdminUsers /></PageTransition></Protected>} />
          <Route path="/si" element={<Protected><PageTransition><SiDashboard /></PageTransition></Protected>} />
          <Route path="/admin/audit-log" element={<Protected><PageTransition><AdminAuditLog /></PageTransition></Protected>} />
        </Routes>
      </AnimatePresence>
    </Suspense>
  );
}

function App() {
  return (
    <AuthProvider>
      <AnimatedRoutes />
    </AuthProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </Provider>
  </React.StrictMode>,
);
