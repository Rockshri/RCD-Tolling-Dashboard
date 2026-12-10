import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { ApiError } from '../lib/api';

// Glassmorphism login — a single vibrant backdrop with floating blurred colour
// orbs; the brand panel and the sign-in card are both frosted-glass surfaces
// (semi-transparent fill + backdrop-blur + thin bright border + deep shadow).
// Text stays white throughout since the backdrop is dark/colourful in every
// theme, so the page reads identically in light and dark mode.
export function Login() {
  const { login, me } = useAuth();
  const nav = useNavigate();
  const location = useLocation() as { state?: { from?: string } };
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (me) nav(location.state?.from ?? '/', { replace: true });
  }, [me, nav, location.state?.from]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
      nav(location.state?.from ?? '/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="relative min-h-full overflow-hidden"
      style={{
        background:
          'linear-gradient(135deg, #3B0A1C 0%, #6E0F2E 25%, #8F1238 45%, #B51F45 60%, #3B4FA8 85%, #0F8B8D 100%)',
      }}
    >
      {/* Floating colour orbs — large soft circles blurred into the background.
          These create the colourful depth that frosted glass refracts. */}
      <Orb className="top-[-120px] left-[-80px] w-[520px] h-[520px] bg-rose-500/40" />
      <Orb className="top-[20%] right-[-120px] w-[460px] h-[460px] bg-blue-500/40" />
      <Orb className="bottom-[-140px] left-[25%] w-[560px] h-[560px] bg-fuchsia-500/30" />
      <Orb className="bottom-[10%] right-[18%] w-[320px] h-[320px] bg-teal-400/30" />

      {/* Fine grid pattern over the gradient — adds a touch of infrastructure
          texture without competing with the glass panels. */}
      <svg
        aria-hidden
        className="absolute inset-0 w-full h-full opacity-[0.06] pointer-events-none"
        viewBox="0 0 400 400"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="white" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="400" height="400" fill="url(#grid)" />
      </svg>

      <div className="relative z-10 min-h-screen grid grid-cols-1 lg:grid-cols-5 gap-6 lg:gap-8 px-5 lg:px-10 py-8 lg:py-10">
        {/* Brand panel — subtle glass over the gradient. */}
        <motion.aside
          initial={reduced ? false : { opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-3 relative rounded-3xl overflow-hidden text-white p-8 lg:p-12 flex flex-col justify-between
                     bg-white/[0.06] backdrop-blur-xl
                     border border-white/15 ring-1 ring-white/5
                     shadow-[0_8px_40px_rgba(0,0,0,0.25)]"
        >
          {/* Top-edge highlight — the "lit" rim of a glass panel. */}
          <span
            aria-hidden
            className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent"
          />

          <div className="relative flex items-center gap-4">
            <img
              src="/rcd-bihar-logo.jpg"
              alt="Road Construction Department, Govt. of Bihar"
              className="h-16 w-16 rounded-xl object-cover ring-2 ring-white/40 shadow-xl"
            />
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-white/80 font-semibold">
                Government of Bihar
              </div>
              <div className="font-heading font-bold text-xl leading-tight mt-0.5 drop-shadow">
                Road Construction Department
              </div>
            </div>
          </div>

          <div className="relative max-w-lg mt-10">
            <h1 className="font-heading font-bold text-4xl md:text-5xl lg:text-6xl leading-[1.02] drop-shadow-lg">
              Toll Plaza
              <span className="block bg-gradient-to-r from-white via-rose-100 to-sky-200 bg-clip-text text-transparent">
                Monitor
              </span>
            </h1>
            <p className="mt-5 text-white/90 text-base md:text-lg leading-relaxed">
              Monitoring and data-entry platform for Bihar's toll plazas — civil work,
              system integration, contractor details, and location-finalization progress.
            </p>
            <ul className="mt-8 space-y-3 text-white/95 text-base">
              {[
                'Real-time status across every toll plaza',
                'Role-based access for viewers, editors and admins',
                'Document uploads with geo-tagged image support',
              ].map((t, i) => (
                <motion.li
                  key={t}
                  initial={reduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: 0.15 + i * 0.07 }}
                  className="flex items-start gap-3"
                >
                  <span
                    className="mt-0.5 h-6 w-6 shrink-0 rounded-full bg-white/15 backdrop-blur border border-white/30 flex items-center justify-center text-sm font-bold shadow-inner"
                    aria-hidden
                  >
                    ✓
                  </span>
                  <span className="leading-snug">{t}</span>
                </motion.li>
              ))}
            </ul>
          </div>

          <div className="relative mt-10 text-xs text-white/70 tracking-wide">
            © Road Construction Department, Govt. of Bihar
          </div>
        </motion.aside>

        {/* Sign-in card — the main glass surface. */}
        <div className="lg:col-span-2 flex items-center justify-center">
          <motion.form
            onSubmit={onSubmit}
            initial={reduced ? false : { opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1], delay: 0.08 }}
            className="relative w-full max-w-md p-8 md:p-10 rounded-3xl
                       bg-white/[0.12] backdrop-blur-2xl
                       border border-white/25 ring-1 ring-white/10
                       shadow-[0_20px_60px_rgba(0,0,0,0.35)]
                       text-white"
            aria-labelledby="login-title"
          >
            {/* Bright top rim highlight */}
            <span
              aria-hidden
              className="absolute inset-x-0 top-0 h-px rounded-t-3xl bg-gradient-to-r from-transparent via-white/80 to-transparent"
            />
            {/* Subtle inner glow */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-3xl bg-gradient-to-b from-white/[0.08] to-transparent"
            />

            <div className="relative">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur border border-white/25 text-xs font-semibold uppercase tracking-[0.18em]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]" aria-hidden />
                Secure sign-in
              </div>
              <h2 id="login-title" className="font-heading text-3xl md:text-4xl font-bold mt-4 drop-shadow">
                Welcome back
              </h2>
              <p className="text-white/80 text-base mt-1.5 mb-7">
                Use your official credentials to continue
              </p>

              <GlassField label="Username" icon={<User size={18} />}>
                <input
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className={glassInput}
                  autoComplete="username"
                  required
                />
              </GlassField>

              <div className="mt-5">
                <GlassField label="Password" icon={<Lock size={18} />}>
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${glassInput} pr-11`}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-md text-white/70 hover:text-white hover:bg-white/10 transition"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    aria-pressed={showPw}
                  >
                    {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </GlassField>
              </div>

              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className="mt-5 text-sm font-semibold text-white bg-rose-500/25 border border-rose-200/40 rounded-xl px-3 py-2.5 backdrop-blur-sm flex items-start gap-2"
                  role="alert"
                >
                  <span aria-hidden>⚠</span>
                  <span>{error}</span>
                </motion.div>
              )}

              <motion.button
                whileHover={reduced ? undefined : { scale: 1.015 }}
                whileTap={reduced ? undefined : { scale: 0.985 }}
                type="submit"
                disabled={busy || !username || !password}
                className="mt-7 w-full relative overflow-hidden font-bold text-base py-3 rounded-xl
                           text-white disabled:opacity-50 disabled:cursor-not-allowed transition
                           shadow-[0_12px_30px_rgba(0,0,0,0.35)] border border-white/25
                           bg-gradient-to-r from-rose-500 via-fuchsia-500 to-blue-500"
              >
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent"
                />
                {busy ? 'Signing in…' : 'Sign in'}
              </motion.button>

              <div className="mt-5 text-sm text-center">
                <Link
                  to="/forgot-password"
                  className="text-white/85 font-semibold hover:text-white hover:underline underline-offset-4 decoration-white/60"
                >
                  Forgot password?
                </Link>
              </div>
            </div>
          </motion.form>
        </div>
      </div>
    </div>
  );
}

function Orb({ className }: { className: string }) {
  return (
    <div
      aria-hidden
      className={`absolute rounded-full blur-3xl pointer-events-none ${className}`}
    />
  );
}

function GlassField({
  label, icon, children,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-[11px] font-bold uppercase tracking-[0.18em] text-white/80 mb-1.5">
        {label}
      </span>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/70 pointer-events-none">
          {icon}
        </span>
        {children}
      </div>
    </label>
  );
}

const glassInput =
  'w-full bg-white/10 backdrop-blur text-white placeholder-white/50 ' +
  'border border-white/25 rounded-xl pl-10 pr-3 py-3 text-base outline-none ' +
  'focus:border-white/60 focus:bg-white/15 focus:ring-2 focus:ring-white/25 transition ' +
  'shadow-inner shadow-black/10';
