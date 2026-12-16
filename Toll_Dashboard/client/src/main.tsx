import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { Provider } from 'react-redux';
import { Dashboard } from './pages/Dashboard';
import { PlazaForm } from './pages/PlazaForm';
import { Login } from './pages/Login';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { AdminUsers } from './pages/AdminUsers';
import { AuthProvider, useAuth } from './lib/auth';
import { PageTransition } from './components/PageTransition';
import { store } from './store';
import './index.css';

function Protected({ children }: { children: React.ReactNode }) {
  const { me, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="p-8 text-grey">Loading…</div>;
  if (!me) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <>{children}</>;
}

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <Routes location={location} key={location.pathname}>
        <Route path="/login" element={<PageTransition><Login /></PageTransition>} />
        <Route path="/forgot-password" element={<PageTransition><ForgotPassword /></PageTransition>} />
        <Route path="/reset-password" element={<PageTransition><ResetPassword /></PageTransition>} />
        <Route path="/" element={<Protected><PageTransition><Dashboard /></PageTransition></Protected>} />
        <Route path="/plazas/new" element={<Protected><PageTransition><PlazaForm mode="new" /></PageTransition></Protected>} />
        <Route path="/plazas/:id/edit" element={<Protected><PageTransition><PlazaForm mode="edit" /></PageTransition></Protected>} />
        <Route path="/admin/users" element={<Protected><PageTransition><AdminUsers /></PageTransition></Protected>} />
      </Routes>
    </AnimatePresence>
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
