import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../lib/auth';
import { readDashboardSearch } from '../lib/dashboardReturn';
import { ChangePasswordModal } from './ChangePasswordModal';

export function Header({
  dataAsOf, showAdd, onUploadClick,
}: {
  dataAsOf: string | null;
  showAdd?: boolean;
  onUploadClick?: () => void;
}) {
  const nav = useNavigate();
  const location = useLocation();
  const onSi = location.pathname.startsWith('/si');
  const { me, logout } = useAuth();
  const [dark, setDark] = useState<boolean>(() => localStorage.getItem('theme') === 'dark');
  const [menuOpen, setMenuOpen] = useState(false);
  const [changePwOpen, setChangePwOpen] = useState(false);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    const setVar = () => {
      document.documentElement.style.setProperty('--app-header-height', `${el.offsetHeight}px`);
    };
    setVar();
    const ro = new ResizeObserver(setVar);
    ro.observe(el);
    window.addEventListener('resize', setVar);
    return () => { ro.disconnect(); window.removeEventListener('resize', setVar); };
  }, []);

  // Show both date and time (hours+minutes, 12-hour, user's locale) so operators
  // can tell how fresh the dashboard is at a glance.
  const formatted = dataAsOf
    ? new Date(dataAsOf).toLocaleString('en-IN', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: true,
      })
    : '—';

  const canWrite = me?.role === 'editor' || me?.role === 'admin';

  // CR-UI Phase C: burgundy gradient (deep burgundy → crimson). White text
  // reads 7:1+ against both endpoints, so no split "dark text on the white
  // end" is needed — all right-side utilities are ghost-white.
  return (
    <header
      ref={ref}
      className="sticky top-0 z-40 text-white"
      style={{ background: 'var(--header-gradient)' }}
    >
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-white/25" />
      <div className="mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/rcd-bihar-logo.jpg"
            alt="Road Construction Department, Govt. of Bihar"
            className="h-14 w-14 sm:h-16 sm:w-16 md:h-20 md:w-20 rounded-xl object-cover shrink-0 ring-1 ring-white/30 shadow-md"
          />
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] text-white/80 uppercase tracking-[0.16em] font-semibold">
              Government of Bihar
            </p>
            <h1 className="text-lg sm:text-xl md:text-[22px] font-heading font-bold leading-tight tracking-tight truncate">
              RCD Toll Plaza Monitor
            </h1>
            <p className="hidden sm:block text-xs md:text-sm text-white/85 mt-0.5">Road Construction Department, Bihar</p>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-end">
          <div className="hidden md:block text-right text-sm leading-tight px-3 py-1.5 rounded-lg bg-white/10 border border-white/25">
            <div className="text-white/80 text-[10px] uppercase tracking-wide font-semibold">Data as of</div>
            <div className="font-heading font-semibold num">{formatted}</div>
          </div>
          {showAdd && canWrite && onUploadClick && (
            <button
              onClick={onUploadClick}
              className="bg-white/10 border border-white/30 hover:bg-white/20 text-white font-semibold px-3 py-1.5 rounded-md text-sm transition"
              title="Append rows from an .xlsx workbook"
            >
              Upload Excel
            </button>
          )}
          {showAdd && canWrite && (
            <button
              onClick={() => nav('/plazas/new')}
              className="bg-accent hover:brightness-110 text-white font-semibold px-4 py-1.5 rounded-md shadow-sm text-sm transition"
            >
              + Add toll plaza
            </button>
          )}
          {/* CR-09: SI Dashboard toggle. On /si it reads "Main Dashboard"
              and routes back with the remembered search string so filters
              survive the round trip. On any other page it links to /si. */}
          <button
            onClick={() => {
              if (onSi) {
                const s = readDashboardSearch();
                nav(s ? `/${s}` : '/');
              } else {
                nav('/si');
              }
            }}
            className="bg-white/10 border border-white/30 hover:bg-white/20 text-white px-3 py-1.5 rounded-md text-sm font-semibold transition inline-flex items-center gap-1.5"
            title={onSi ? 'Back to the main dashboard' : 'System Integrator works'}
            aria-label={onSi ? 'Main Dashboard' : 'SI Dashboard'}
          >
            {onSi ? 'Main Dashboard' : 'SI Dashboard'}
          </button>
          <button
            onClick={() => setDark(!dark)}
            className="bg-white/10 border border-white/30 hover:bg-white/20 text-white px-3 py-1.5 rounded-md text-sm font-semibold transition inline-flex items-center gap-1.5"
            aria-label="Toggle theme"
          >
            <span aria-hidden>{dark ? '☀' : '☾'}</span>
            <span className="hidden sm:inline">{dark ? 'Light' : 'Dark'}</span>
          </button>
          {me && (
            <div className="relative flex items-center gap-2 pl-2 sm:pl-3 border-l border-white/20">
              <button
                onClick={() => setMenuOpen((v) => !v)}
                className="text-right text-sm px-2.5 py-1.5 rounded-md bg-white/10 border border-white/25 hover:bg-white/20 text-white transition"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
              >
                <div className="font-semibold leading-tight">{me.username} ▾</div>
                <div className="opacity-80 text-xs capitalize leading-tight">{me.role}</div>
              </button>
              <AnimatePresence>
              {menuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  style={{ transformOrigin: 'top right' }}
                  className="glass-strong absolute right-0 top-full mt-2 w-60 text-ink rounded-xl py-1.5 z-30"
                  role="menu"
                  onMouseLeave={() => setMenuOpen(false)}
                >
                  <button
                    onClick={() => { setMenuOpen(false); setChangePwOpen(true); }}
                    className="w-full text-left px-4 py-2.5 text-sm font-semibold hover:bg-white/20 transition rounded-md mx-1"
                  >
                    Change my password
                  </button>
                  {me.role === 'admin' && (
                    <>
                      <button
                        onClick={() => { setMenuOpen(false); nav('/admin/users'); }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold hover:bg-white/20 transition rounded-md mx-1"
                      >
                        Manage users
                      </button>
                      <button
                        onClick={() => { setMenuOpen(false); nav('/admin/audit-log'); }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold hover:bg-white/20 transition rounded-md mx-1"
                      >
                        Audit log
                      </button>
                    </>
                  )}
                  <div className="h-px my-1 mx-3 bg-current opacity-20" />
                  <button
                    onClick={async () => { setMenuOpen(false); await logout(); nav('/login'); }}
                    className="w-full text-left px-4 py-2.5 text-sm font-bold text-bad hover:bg-bad/15 transition rounded-md mx-1"
                  >
                    Sign out
                  </button>
                </motion.div>
              )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
      <ChangePasswordModal open={changePwOpen} onClose={() => setChangePwOpen(false)} />
    </header>
  );
}
