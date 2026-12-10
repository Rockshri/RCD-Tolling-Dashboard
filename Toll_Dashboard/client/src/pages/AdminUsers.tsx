import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Header } from '../components/Header';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { dashboardReturnUrl } from '../lib/dashboardReturn';

type AdminUser = {
  id: number;
  username: string;
  email: string | null;
  role: 'viewer' | 'editor' | 'admin';
  disabled: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  lastLoginAt: string | null;
};

export function AdminUsers() {
  const nav = useNavigate();
  const { me } = useAuth();
  const [rows, setRows] = useState<AdminUser[] | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [search, setSearch] = useState('');
  const reduced = useReducedMotion();

  async function refresh() {
    const data = await api<{ users: AdminUser[] }>('/admin/users');
    setRows(data.users);
  }
  useEffect(() => { refresh(); }, []);

  const stats = useMemo(() => {
    if (!rows) return null;
    return {
      total: rows.length,
      admins: rows.filter((u) => u.role === 'admin').length,
      editors: rows.filter((u) => u.role === 'editor').length,
      viewers: rows.filter((u) => u.role === 'viewer').length,
      disabled: rows.filter((u) => u.disabled).length,
    };
  }, [rows]);

  const filtered = useMemo(() => {
    if (!rows) return null;
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        (u.email ?? '').toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q),
    );
  }, [rows, search]);

  if (!me) return null;
  if (me.role !== 'admin') {
    return (
      <div className="min-h-full">
        <Header dataAsOf={null} />
        <main className="max-w-xl mx-auto px-4 py-10">
          <div className="glass rounded-2xl p-8 text-center shadow-sm">
            <div className="mx-auto h-14 w-14 rounded-full bg-bad/10 flex items-center justify-center text-2xl text-bad mb-3" aria-hidden>⛔</div>
            <h1 className="font-heading text-2xl font-bold text-ink">Forbidden</h1>
            <p className="text-grey mt-2 text-base">Only administrators can access user management.</p>
            <button
              onClick={() => nav('/')}
              className="mt-5 inline-flex items-center gap-1 text-accent font-semibold hover:underline"
            >
              ← Back to dashboard
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-full">
      <Header dataAsOf={null} />

      {/* Hero banner */}
      <div
        className="relative overflow-hidden"
        style={{ background: 'linear-gradient(120deg, #8F1238 0%, #B51F45 55%, #2563EB 140%)' }}
      >
        <div
          className="absolute inset-0 pointer-events-none opacity-30"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, rgba(255,255,255,0.35), transparent 42%), radial-gradient(circle at 85% 65%, rgba(255,255,255,0.18), transparent 46%)',
          }}
        />
        <div className="relative max-w-[1100px] mx-auto px-4 lg:px-6 py-8 text-white">
          <button
            onClick={() => nav(dashboardReturnUrl())}
            className="inline-flex items-center gap-1 text-sm text-white/85 hover:text-white transition"
          >
            <span aria-hidden>←</span> Back to dashboard
          </button>
          <div className="mt-3 flex items-end justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center text-2xl" aria-hidden>👥</div>
              <div>
                <h1 className="font-heading text-3xl md:text-4xl font-bold leading-tight">Manage Users</h1>
                <p className="text-sm md:text-base text-white/85 mt-1">Control who can access the dashboard and what they can change.</p>
              </div>
            </div>
            <button
              onClick={() => setShowCreate(true)}
              className="bg-white text-brand-burgundy font-bold px-5 py-2.5 rounded-lg shadow-md hover:shadow-lg hover:brightness-95 transition"
            >
              + Add user
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-[1100px] mx-auto px-4 lg:px-6 py-6">
        {/* Stat chips */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
            <StatChip label="Total" value={stats.total} tone="accent" />
            <StatChip label="Admins" value={stats.admins} tone="burgundy" />
            <StatChip label="Editors" value={stats.editors} tone="info" />
            <StatChip label="Viewers" value={stats.viewers} tone="muted" />
            <StatChip label="Disabled" value={stats.disabled} tone="bad" />
          </div>
        )}

        {/* Search */}
        <div className="mb-4 flex items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-grey text-base" aria-hidden>🔍</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by username, email or role…"
              className="w-full pl-10 pr-3 py-3 text-base"
            />
          </div>
          {filtered && (
            <div className="text-sm text-grey">
              {filtered.length} of {rows?.length ?? 0}
            </div>
          )}
        </div>

        {rows == null ? (
          <div className="glass rounded-2xl p-10 text-center text-grey">Loading users…</div>
        ) : filtered && filtered.length === 0 ? (
          <div className="glass rounded-2xl p-10 text-center">
            <div className="text-4xl mb-2" aria-hidden>🔍</div>
            <div className="text-ink font-semibold text-lg">No matching users</div>
            <div className="text-grey text-sm mt-1">Try a different search term.</div>
          </div>
        ) : (
          <div className="glass rounded-2xl overflow-hidden shadow-sm">
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-base">
                <thead className="bg-darkgrey text-white">
                  <tr>
                    <Th>User</Th>
                    <Th>Role</Th>
                    <Th>Status</Th>
                    <Th>Last login</Th>
                    <Th>Actions</Th>
                  </tr>
                </thead>
                <AnimatePresence initial={false}>
                  <tbody>
                    {filtered!.map((u, idx) => (
                      <motion.tr
                        key={u.id}
                        initial={reduced ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22, delay: Math.min(idx * 0.02, 0.2) }}
                        className="border-t border-bord hover:bg-white/30 dark:hover:bg-white/5 transition"
                      >
                        <Td>
                          <div className="flex items-center gap-3">
                            <Avatar username={u.username} role={u.role} />
                            <div className="min-w-0">
                              <div className="font-semibold text-ink truncate">
                                {u.username}
                                {u.id === me.id && <span className="ml-2 text-xs font-normal text-grey">(you)</span>}
                              </div>
                              <div className="text-sm text-grey truncate">{u.email || '—'}</div>
                            </div>
                          </div>
                        </Td>
                        <Td>
                          <RoleSelect
                            value={u.role}
                            disabled={u.id === me.id}
                            onChange={async (newRole) => {
                              await api(`/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ role: newRole }) });
                              await refresh();
                            }}
                          />
                        </Td>
                        <Td>
                          <div className="flex items-center gap-2 flex-wrap">
                            {u.disabled ? (
                              <StatusPill tone="bad">Disabled</StatusPill>
                            ) : (
                              <StatusPill tone="good">Active</StatusPill>
                            )}
                            {u.mustChangePassword && <StatusPill tone="warn">PW change</StatusPill>}
                          </div>
                        </Td>
                        <Td>
                          {u.lastLoginAt ? (
                            <span className="num text-ink">{new Date(u.lastLoginAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                          ) : (
                            <span className="text-grey italic">never</span>
                          )}
                        </Td>
                        <Td>
                          <div className="flex gap-3 text-sm font-semibold">
                            <button
                              onClick={() => setResetTarget(u)}
                              className="text-accent hover:underline"
                            >
                              Reset password
                            </button>
                            {u.id !== me.id && (
                              <button
                                onClick={async () => {
                                  await api(`/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ disabled: !u.disabled }) });
                                  await refresh();
                                }}
                                className={u.disabled ? 'text-good hover:underline' : 'text-bad hover:underline'}
                              >
                                {u.disabled ? 'Enable' : 'Disable'}
                              </button>
                            )}
                          </div>
                        </Td>
                      </motion.tr>
                    ))}
                  </tbody>
                </AnimatePresence>
              </table>
            </div>

            {/* Mobile card list */}
            <div className="md:hidden divide-y divide-bord">
              {filtered!.map((u) => (
                <div key={u.id} className="p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <Avatar username={u.username} role={u.role} />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-ink truncate">
                        {u.username}{u.id === me.id && <span className="ml-1 text-xs text-grey">(you)</span>}
                      </div>
                      <div className="text-sm text-grey truncate">{u.email || '—'}</div>
                    </div>
                    {u.disabled
                      ? <StatusPill tone="bad">Disabled</StatusPill>
                      : <StatusPill tone="good">Active</StatusPill>}
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <RoleSelect
                      value={u.role}
                      disabled={u.id === me.id}
                      onChange={async (newRole) => {
                        await api(`/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ role: newRole }) });
                        await refresh();
                      }}
                    />
                    <span className="text-grey text-xs">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString('en-IN') : 'never'}
                    </span>
                  </div>
                  <div className="flex gap-3 text-sm font-semibold">
                    <button onClick={() => setResetTarget(u)} className="text-accent hover:underline">Reset password</button>
                    {u.id !== me.id && (
                      <button
                        onClick={async () => {
                          await api(`/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ disabled: !u.disabled }) });
                          await refresh();
                        }}
                        className={u.disabled ? 'text-good hover:underline' : 'text-bad hover:underline'}
                      >
                        {u.disabled ? 'Enable' : 'Disable'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <CreateUserDialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreated={() => { setShowCreate(false); refresh(); }}
      />
      <AdminResetDialog
        target={resetTarget}
        onClose={() => setResetTarget(null)}
        onDone={() => { setResetTarget(null); refresh(); }}
      />
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="px-4 py-2.5 text-left font-heading font-semibold text-[11px] uppercase tracking-wide text-white/90">
      {children}
    </th>
  );
}

function Td({ children }: { children: React.ReactNode }) {
  return <td className="px-4 py-3 align-middle text-ink">{children}</td>;
}

const roleColors: Record<AdminUser['role'], { bg: string; text: string; ring: string }> = {
  admin:  { bg: 'bg-brand-burgundy', text: 'text-white',   ring: 'ring-brand-burgundy/30' },
  editor: { bg: 'bg-accent',          text: 'text-white',   ring: 'ring-accent/30' },
  viewer: { bg: 'bg-grey',            text: 'text-white',   ring: 'ring-grey/30' },
};

function Avatar({ username, role }: { username: string; role: AdminUser['role'] }) {
  const initials = username.slice(0, 2).toUpperCase();
  const c = roleColors[role];
  return (
    <div
      className={`shrink-0 h-10 w-10 rounded-full ${c.bg} ${c.text} ring-2 ${c.ring} flex items-center justify-center font-heading font-bold text-sm`}
      aria-hidden
    >
      {initials}
    </div>
  );
}

function StatusPill({
  children, tone,
}: {
  children: React.ReactNode;
  tone: 'good' | 'bad' | 'warn';
}) {
  const classes = {
    good: 'bg-good/15 text-good ring-1 ring-good/30',
    bad:  'bg-bad/15 text-bad ring-1 ring-bad/30',
    warn: 'bg-warn/15 text-warn ring-1 ring-warn/30',
  }[tone];
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full ${classes}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {children}
    </span>
  );
}

function StatChip({
  label, value, tone,
}: {
  label: string;
  value: number;
  tone: 'accent' | 'burgundy' | 'info' | 'muted' | 'bad';
}) {
  const palette = {
    accent:   { ring: 'ring-accent/30',          bar: 'bg-accent',          num: 'text-accent' },
    burgundy: { ring: 'ring-brand-burgundy/30',  bar: 'bg-brand-burgundy',  num: 'text-brand-burgundy' },
    info:     { ring: 'ring-accent/25',          bar: 'bg-accent',          num: 'text-accent' },
    muted:    { ring: 'ring-grey/30',            bar: 'bg-grey',            num: 'text-ink' },
    bad:      { ring: 'ring-bad/30',             bar: 'bg-bad',             num: 'text-bad' },
  }[tone];
  return (
    <div className={`relative overflow-hidden glass rounded-2xl p-5 ring-1 ${palette.ring}`}>
      <div className={`absolute left-0 top-0 h-full w-1 ${palette.bar}`} />
      <div className="pl-2">
        <div className="text-xs font-bold text-grey uppercase tracking-wider">{label}</div>
        <div className={`num font-bold text-3xl mt-1 ${palette.num}`}>{value}</div>
      </div>
    </div>
  );
}

function RoleSelect({ value, disabled, onChange }: {
  value: AdminUser['role'];
  disabled?: boolean;
  onChange: (r: AdminUser['role']) => void | Promise<void>;
}) {
  return (
    <select
      value={value}
      disabled={disabled}
      title={disabled ? 'You cannot change your own role' : undefined}
      onChange={(e) => onChange(e.target.value as AdminUser['role'])}
      className="rounded-lg px-3 py-2 text-sm font-bold disabled:opacity-60"
    >
      <option value="viewer">viewer</option>
      <option value="editor">editor</option>
      <option value="admin">admin</option>
    </select>
  );
}

function CreateUserDialog({ open, onClose, onCreated }: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AdminUser['role']>('viewer');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) { setUsername(''); setEmail(''); setPassword(''); setRole('viewer'); setError(null); }
  }, [open]);

  if (!open) return null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/admin/users', {
        method: 'POST',
        body: JSON.stringify({ username, email: email || undefined, password, role }),
      });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Create failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogShell onClose={onClose} title="Add user" subtitle="Create a new dashboard account.">
      <form onSubmit={onSubmit} className="space-y-4">
        <DialogField label="Username" required>
          <input autoFocus value={username} onChange={(e) => setUsername(e.target.value)} required minLength={2}
            className={dialogInput} />
        </DialogField>
        <DialogField label="Email (for password reset)">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={dialogInput} />
        </DialogField>
        <DialogField label="Initial password" required hint="Min 10 characters. User is forced to change this on first login.">
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={10}
            className={dialogInput} />
        </DialogField>
        <DialogField label="Role" required>
          <select value={role} onChange={(e) => setRole(e.target.value as AdminUser['role'])} className={dialogInput}>
            <option value="viewer">viewer (read-only)</option>
            <option value="editor">editor (can add/edit plazas)</option>
            <option value="admin">admin (full access)</option>
          </select>
        </DialogField>
        {error && <div className="text-sm font-semibold text-bad bg-bad/10 border border-bad/30 rounded-lg px-3 py-2">{error}</div>}
        <div className="flex gap-2 justify-end pt-2">
          <button type="button" onClick={onClose} className="glass-soft text-ink px-5 py-2.5 rounded-xl hover:brightness-110 font-bold transition">Cancel</button>
          <button type="submit" disabled={busy || !username || password.length < 10}
            className="bg-accent text-white px-5 py-2 rounded-lg font-bold shadow-sm hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition">
            {busy ? 'Creating…' : 'Create user'}
          </button>
        </div>
      </form>
    </DialogShell>
  );
}

function AdminResetDialog({ target, onClose, onDone }: {
  target: AdminUser | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (target) { setNewPassword(''); setError(null); }
  }, [target]);

  if (!target) return null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/users/${target.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Reset failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogShell onClose={onClose} title={`Reset password for ${target.username}`} subtitle="They'll be forced to change this on next login and any active sessions will be signed out.">
      <form onSubmit={onSubmit} className="space-y-4">
        <DialogField label="New password" required hint="Minimum 10 characters.">
          <input autoFocus type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={10}
            className={dialogInput} />
        </DialogField>
        {error && <div className="text-sm font-semibold text-bad bg-bad/10 border border-bad/30 rounded-lg px-3 py-2">{error}</div>}
        <div className="flex gap-2 justify-end pt-2">
          <button type="button" onClick={onClose} className="glass-soft text-ink px-5 py-2.5 rounded-xl hover:brightness-110 font-bold transition">Cancel</button>
          <button type="submit" disabled={busy || newPassword.length < 10}
            className="bg-accent text-white px-5 py-2 rounded-lg font-bold shadow-sm hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition">
            {busy ? 'Resetting…' : 'Reset password'}
          </button>
        </div>
      </form>
    </DialogShell>
  );
}

function DialogShell({
  title, subtitle, children, onClose,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-sm px-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="glass-strong rounded-2xl w-[min(560px,calc(100vw-32px))] overflow-hidden"
        >
          <div
            className="px-6 py-4 text-white"
            style={{ background: 'linear-gradient(120deg, #8F1238 0%, #B51F45 70%, #2563EB 150%)' }}
          >
            <h2 className="font-heading font-bold text-xl">{title}</h2>
            {subtitle && <p className="text-sm text-white/85 mt-1">{subtitle}</p>}
          </div>
          <div className="p-6">{children}</div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

function DialogField({
  label, required, hint, children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-xs font-bold text-grey uppercase tracking-wider mb-1.5">
        {label}{required && <span className="text-bad ml-0.5">*</span>}
      </span>
      {children}
      {hint && <span className="block text-xs text-grey mt-1">{hint}</span>}
    </label>
  );
}

const dialogInput = 'w-full px-3 py-3 text-base';
