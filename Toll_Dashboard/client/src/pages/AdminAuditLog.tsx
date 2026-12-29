import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from '../components/Header';
import { useAuth } from '../lib/auth';
import { useGetAuditLogQuery, type AuditLogRow } from '../store/api';

const FIELD_LABELS: Record<string, string> = {
  _created: 'Plaza created',
  _deleted: 'Plaza deleted',
  _deleted_all: 'All plazas deleted',
  user_created: 'User created',
  user_role: 'User role changed',
  user_email: 'User email changed',
  user_disabled: 'User disabled flag changed',
  user_admin_reset_password: 'User password reset (by admin)',
};

function actionLabel(r: AuditLogRow): string {
  if (r.field && FIELD_LABELS[r.field]) return FIELD_LABELS[r.field]!;
  if (r.field && !r.field.startsWith('_')) return `Field updated: ${r.field}`;
  return r.field ?? 'Event';
}

function actionTone(r: AuditLogRow): string {
  if (r.field === '_created' || r.field === 'user_created') return 'bg-good/10 text-good border-good/30';
  if (r.field === '_deleted' || r.field === '_deleted_all') return 'bg-bad/10 text-bad border-bad/30';
  if (r.field?.startsWith('user_')) return 'bg-accent/10 text-accent border-accent/30';
  return 'bg-warn/10 text-warn border-warn/30';
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
}

export function AdminAuditLog() {
  const nav = useNavigate();
  const { me } = useAuth();
  const [page, setPage] = useState(1);
  const pageSize = 50;
  const q = useGetAuditLogQuery({ page, pageSize }, { skip: me?.role !== 'admin' });
  const rows: AuditLogRow[] = q.data?.rows ?? [];
  const total = q.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  if (!me) return null;
  if (me.role !== 'admin') {
    return (
      <div className="min-h-full">
        <Header dataAsOf={null} />
        <main className="max-w-xl mx-auto px-4 py-10">
          <div className="glass rounded-2xl p-8 text-center shadow-sm">
            <div className="mx-auto h-14 w-14 rounded-full bg-bad/10 flex items-center justify-center text-2xl text-bad mb-3" aria-hidden>⛔</div>
            <h1 className="font-heading text-2xl font-bold text-ink">Forbidden</h1>
            <p className="text-grey mt-2 text-base">Only administrators can view the audit log.</p>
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
      <main className="max-w-[1100px] mx-auto px-4 lg:px-6 py-6">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
          <div>
            <h1 className="font-heading text-2xl font-bold text-ink">Audit log</h1>
            <p className="text-grey text-sm mt-1">
              All plaza and user management activity. Newest first.
            </p>
          </div>
          <button
            onClick={() => nav('/admin/users')}
            className="text-sm font-semibold text-accent hover:underline"
          >
            Go to User management →
          </button>
        </div>

        <div className="glass rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-page/60 text-grey text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">When</th>
                  <th className="text-left px-4 py-3 font-semibold">Who</th>
                  <th className="text-left px-4 py-3 font-semibold">Action</th>
                  <th className="text-left px-4 py-3 font-semibold">Target</th>
                  <th className="text-left px-4 py-3 font-semibold">From → To</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-bord">
                {q.isLoading && (
                  <tr><td colSpan={5} className="px-4 py-6 text-center text-grey">Loading…</td></tr>
                )}
                {!q.isLoading && rows.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-6 text-center text-grey">No activity yet.</td></tr>
                )}
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-accent/5">
                    <td className="px-4 py-3 text-ink num whitespace-nowrap">{fmtDate(r.changedAt)}</td>
                    <td className="px-4 py-3 text-ink">{r.username ?? <span className="text-grey">system</span>}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block border rounded-full px-2.5 py-0.5 text-xs font-semibold ${actionTone(r)}`}>
                        {actionLabel(r)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ink">
                      {r.plazaId != null
                        ? (r.plazaCode ?? r.plazaRoadName ?? `Plaza #${r.plazaId}`)
                        : <span className="text-grey">—</span>}
                    </td>
                    <td className="px-4 py-3 text-ink text-xs break-words max-w-[360px]">
                      <span className="text-grey">{r.oldValue ?? '∅'}</span>
                      {' → '}
                      <span className="font-semibold">{r.newValue ?? '∅'}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between px-4 py-3 border-t border-bord text-sm">
            <span className="text-grey">
              Page {page} of {totalPages} · {total} events
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 border border-bord rounded hover:bg-page disabled:opacity-40 disabled:cursor-not-allowed"
              >
                ← Prev
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 border border-bord rounded hover:bg-page disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next →
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
