// CR-09: System Integrator (SI) works dashboard. One table, one row per
// plaza, one column per SI activity (16 today). Admin/editor can type free
// text per cell; the save goes out on blur or Ctrl+Enter. Clicking the
// plaza name opens an SI-specific detail modal; a "View full plaza
// record" button inside that modal reuses the main PlazaDetailModal.
//
// Scope limited per CR-09:
//   - no filter bar, no status cards, no KPI strip
//   - only a text search box (plaza name, code, division)
//   - all plazas, Not Feasible stays included (no toggle)

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Header } from '../components/Header';
import { PlazaDetailModal } from '../components/PlazaDetailModal';
import { SiDetailModal } from '../components/SiDetailModal';
import {
  useGetFiltersQuery,
  useGetSiWorksQuery,
  useUpdateSiWorkMutation,
} from '../store/api';
import type { SiActivity, SiWorkRow } from '../lib/api';
import { useAuth } from '../lib/auth';
import { errorMessage } from '../lib/api';

export function SiDashboard() {
  const { me } = useAuth();
  const canEdit = me?.role === 'editor' || me?.role === 'admin';
  const filtersQ = useGetFiltersQuery();
  const siQ = useGetSiWorksQuery();
  const [search, setSearch] = useState('');
  const [siSelected, setSiSelected] = useState<SiWorkRow | null>(null);
  const [fullPlazaId, setFullPlazaId] = useState<number | null>(null);
  const reduced = useReducedMotion();

  const data = siQ.data;
  const filters = filtersQ.data;

  const filteredRows = useMemo<SiWorkRow[]>(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data.rows;
    return data.rows.filter((r) => {
      const name = (r.plazaName ?? r.roadName ?? '').toLowerCase();
      const code = (r.plazaCode ?? '').toLowerCase();
      const div = (r.division ?? '').toLowerCase();
      return name.includes(q) || code.includes(q) || div.includes(q);
    });
  }, [data, search]);

  if (siQ.isLoading || filtersQ.isLoading) {
    return (
      <div className="min-h-full">
        <Header dataAsOf={null} />
        <main className="max-w-[1400px] mx-auto px-4 lg:px-6 py-6">
          <div className="h-10 w-72 rounded skeleton mb-4" />
          <div className="h-40 rounded-2xl glass" />
        </main>
      </div>
    );
  }

  if (siQ.isError || !data) {
    return (
      <div className="min-h-full">
        <Header dataAsOf={null} />
        <main className="max-w-[1400px] mx-auto px-4 lg:px-6 py-10">
          <div className="glass rounded-2xl p-8 text-center">
            <h1 className="font-heading text-2xl font-bold text-ink">
              Could not load SI works
            </h1>
            <p className="text-grey mt-2">
              {errorMessage(siQ.error, 'Please try again or sign in.')}
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-full">
      <Header dataAsOf={data.latestUpdate ?? null} />
      <main className="max-w-[1400px] mx-auto px-4 lg:px-6 py-6">
        <motion.header
          initial={reduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="flex items-end justify-between flex-wrap gap-3 mb-4"
        >
          <div className="min-w-0">
            <h1 className="font-heading font-semibold text-ink text-2xl">
              System Integrator Works
            </h1>
            <p className="text-sm text-grey mt-0.5">
              {data.rows.length} toll plaza{data.rows.length === 1 ? '' : 's'}
              <span className="ml-1 text-xs">
                · {data.activities.length} activit{data.activities.length === 1 ? 'y' : 'ies'}
              </span>
            </p>
          </div>
          <label className="block w-full sm:w-80">
            <span className="sr-only">Search plaza, code or division</span>
            <input
              type="search"
              placeholder="Search plaza, code or division"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg"
            />
          </label>
        </motion.header>

        <SiTable
          activities={data.activities}
          rows={filteredRows}
          canEdit={canEdit}
          onOpenPlaza={(row) => setSiSelected(row)}
        />

        {filteredRows.length === 0 && (
          <div className="glass rounded-2xl p-10 text-center mt-4">
            <p className="text-grey">No plazas match the search.</p>
          </div>
        )}
      </main>

      {siSelected && (
        <SiDetailModal
          row={siSelected}
          activities={data.activities}
          canEdit={canEdit}
          onClose={() => setSiSelected(null)}
          onOpenFullRecord={(id) => {
            setSiSelected(null);
            setFullPlazaId(id);
          }}
        />
      )}
      {filters && (
        <PlazaDetailModal
          plazaId={fullPlazaId}
          filters={filters}
          onClose={() => setFullPlazaId(null)}
        />
      )}
    </div>
  );
}

// ─── Table (desktop) + card list (mobile) ──────────────────────────────

type SiTableProps = {
  activities: SiActivity[];
  rows: SiWorkRow[];
  canEdit: boolean;
  onOpenPlaza: (row: SiWorkRow) => void;
};

function SiTable({ activities, rows, canEdit, onOpenPlaza }: SiTableProps) {
  // Column widths: identity columns are sticky-left and sized for comfort;
  // activity columns each get a minimum width so the per-cell text wraps
  // sensibly instead of squeezing to one word per line.
  // CR-09 Q5 answer: Division + Circle + Agency, plus a read-only SI
  // status column. Only S.No and Plaza stay sticky-left — anything more
  // would eat the viewport on 1366 px laptops.
  const activityMinWidth = 220;
  const identityWidths = {
    sNo: 52,
    plaza: 220,
    division: 140,
    circle: 130,
    agency: 100,
    siStatus: 150,
  };
  const totalMinWidth =
    identityWidths.sNo
    + identityWidths.plaza
    + identityWidths.division
    + identityWidths.circle
    + identityWidths.agency
    + identityWidths.siStatus
    + activities.length * activityMinWidth;

  if (rows.length === 0) {
    // Empty state handled by the caller to differentiate "no data" from
    // "no match for search"; no table rendering needed here.
    return null;
  }

  return (
    <div className="glass rounded-2xl overflow-hidden">
      {/* Desktop table — the page itself never scrolls sideways; this
          container is the scroll box, matching PlazaTable's pattern. */}
      <div
        className="hidden lg:block overflow-auto rounded-2xl"
        style={{ maxHeight: 'clamp(420px, calc(100vh - 160px), 1400px)' }}
      >
        <table
          className="text-[13px] border-separate border-spacing-0"
          style={{ minWidth: `${totalMinWidth}px`, width: '100%' }}
        >
          <thead>
            <tr>
              <StickyTh style={{ left: 0, width: identityWidths.sNo, minWidth: identityWidths.sNo }}>
                S.No
              </StickyTh>
              <StickyTh style={{ left: identityWidths.sNo, width: identityWidths.plaza, minWidth: identityWidths.plaza }}>
                Plaza
              </StickyTh>
              <Th style={{ minWidth: identityWidths.division }}>Division</Th>
              <Th style={{ minWidth: identityWidths.circle }}>Circle</Th>
              <Th style={{ minWidth: identityWidths.agency }}>Agency</Th>
              <Th style={{ minWidth: identityWidths.siStatus }}>SI status</Th>
              {/* SI activity headers rendered bold per user request so the
                  16 activity columns stand apart from the identity ones. */}
              {activities.map((a) => (
                <Th key={a.key} style={{ minWidth: activityMinWidth }} bold>
                  {a.label}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => {
              const zebra = idx % 2 === 1 ? 'bg-black/[0.03] dark:bg-white/[0.04]' : '';
              return (
                <tr
                  key={r.id}
                  className={`${zebra} hover:bg-accent/15 transition-colors`}
                >
                  <StickyTd
                    style={{ left: 0, width: identityWidths.sNo, minWidth: identityWidths.sNo }}
                    className={zebra}
                  >
                    <span className="num font-semibold">{r.sNo ?? idx + 1}</span>
                  </StickyTd>
                  <StickyTd
                    style={{ left: identityWidths.sNo, width: identityWidths.plaza, minWidth: identityWidths.plaza }}
                    className={zebra}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenPlaza(r)}
                      className="text-left hover:underline decoration-dotted"
                      title="Open SI detail"
                    >
                      <div className="font-semibold text-ink break-words">
                        {r.plazaName?.trim() || r.roadName}
                      </div>
                      {r.plazaCode && (
                        <div className="text-grey text-[11px] num">{r.plazaCode}</div>
                      )}
                    </button>
                  </StickyTd>
                  <Td>{r.division ?? '—'}</Td>
                  <Td>{r.circle ?? '—'}</Td>
                  <Td className="num">{r.agency ?? '—'}</Td>
                  <Td>{r.siStatusLabel ?? '—'}</Td>
                  {activities.map((a) => (
                    <Td key={a.key}>
                      <ActivityCell
                        plazaId={r.id}
                        activityKey={a.key}
                        activityLabel={a.label}
                        value={r.values[a.key] ?? ''}
                        canEdit={canEdit}
                      />
                    </Td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile: one card per plaza. Tapping opens the detail modal where
          editing happens (inline cell editing on a phone would be cramped). */}
      <ul className="lg:hidden divide-y divide-bord">
        {rows.map((r, idx) => {
          const filled = activities.filter((a) => (r.values[a.key] ?? '').trim() !== '').length;
          return (
            <li
              key={r.id}
              onClick={() => onOpenPlaza(r)}
              className="p-4 cursor-pointer hover:bg-white/20 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-start gap-3">
                <span className="num shrink-0 w-9 h-9 flex items-center justify-center text-sm font-bold bg-accent/15 text-accent rounded-lg">
                  {r.sNo ?? idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-ink truncate">
                    {r.plazaName?.trim() || r.roadName}
                  </div>
                  <div className="text-[11px] text-grey num">
                    {r.plazaCode || '—'} · {r.division ?? '—'}
                    {r.circle ? ` · ${r.circle}` : ''}
                    {r.agency ? ` · ${r.agency}` : ''}
                  </div>
                  {r.siStatusLabel && (
                    <div className="text-[11px] text-ink mt-0.5">
                      <span className="text-grey">SI status:</span> {r.siStatusLabel}
                    </div>
                  )}
                  <div className="text-xs text-ink mt-1">
                    <span className="font-semibold">{filled}</span> of {activities.length} filled
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ─── Inline activity cell ───────────────────────────────────────────────

function ActivityCell({
  plazaId, activityKey, activityLabel, value, canEdit,
}: {
  plazaId: number;
  activityKey: string;
  activityLabel: string;
  value: string;
  canEdit: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [update] = useUpdateSiWorkMutation();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Keep the local draft in sync when the server returns a new value for
  // this cell (e.g. another tab edited it). Only when we're NOT editing,
  // so the user's in-flight keystrokes aren't clobbered.
  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  useEffect(() => {
    if (editing) textareaRef.current?.focus();
  }, [editing]);

  async function commit(next: string) {
    const trimmed = next.trim();
    if (trimmed === value.trim()) {
      setEditing(false);
      return;
    }
    if (trimmed.length > 500) {
      setErrMsg(`Max 500 characters (got ${trimmed.length})`);
      setStatus('error');
      return;
    }
    setStatus('saving');
    setErrMsg(null);
    try {
      await update({
        plazaId,
        values: { [activityKey]: trimmed === '' ? null : trimmed },
      }).unwrap();
      setStatus('saved');
      setEditing(false);
      setTimeout(() => setStatus((s) => (s === 'saved' ? 'idle' : s)), 1500);
    } catch (err) {
      setErrMsg(errorMessage(err, 'Could not save'));
      setStatus('error');
      // Keep editing so the user can retry; don't lose their text.
    }
  }

  if (!canEdit) {
    // Viewers: plain wrapped text; no edit affordance. "—" when empty.
    // CR follow-up: bold text so SI values read at a glance.
    return (
      <div
        className="text-ink whitespace-pre-wrap break-words line-clamp-3 font-bold"
        title={value || undefined}
      >
        {value.trim() ? value : <span className="text-grey font-normal">—</span>}
      </div>
    );
  }

  if (editing) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { setDraft(value); setEditing(false); setStatus('idle'); }
          if (e.key === 'Enter' && e.ctrlKey) commit(draft);
        }}
      >
        <textarea
          ref={textareaRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, 500))}
          onBlur={() => commit(draft)}
          rows={3}
          maxLength={500}
          aria-label={`${activityLabel} for plaza ${plazaId}`}
          className="w-full resize-y rounded-md border border-accent bg-card text-ink text-[12px] px-2 py-1 focus:outline-none focus:ring-2 focus:ring-accent/40"
        />
        <div className="flex items-center justify-between mt-0.5 text-[10px]">
          <span
            className={
              status === 'saving' ? 'text-grey'
              : status === 'saved' ? 'text-good'
              : status === 'error' ? 'text-bad'
              : 'text-grey/70'
            }
          >
            {status === 'saving' ? 'Saving…'
              : status === 'saved' ? 'Saved'
              : status === 'error' ? (errMsg ?? 'Error')
              : 'Ctrl+Enter to save · Esc to cancel'}
          </span>
          <span className="text-grey num">{draft.length}/500</span>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); setEditing(true); }}
      className="w-full text-left rounded hover:bg-accent/10 focus:outline-none focus:ring-2 focus:ring-accent/40 px-1 py-0.5 -mx-1 -my-0.5"
      title={value || 'Click to add text'}
    >
      {value.trim() ? (
        <span className="text-ink whitespace-pre-wrap break-words line-clamp-3 block font-bold">
          {value}
        </span>
      ) : (
        <span className="text-grey italic">—</span>
      )}
      {status === 'saved' && (
        <span className="text-[10px] text-good">Saved</span>
      )}
    </button>
  );
}

// ─── Table cell primitives ─────────────────────────────────────────────

function Th({
  children, style, bold,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
  bold?: boolean;
}) {
  // `bold` upgrades the font weight for SI activity columns so they stand
  // apart from the identity columns (user preference, 2026-12-29).
  return (
    <th
      style={style}
      className={`sticky top-0 z-10 bg-darkgrey text-white px-2 py-2 text-left font-heading text-[11px] leading-tight uppercase tracking-wide align-top whitespace-normal break-words shadow-[0_2px_4px_-1px_rgba(0,0,0,0.35)] ${bold ? 'font-extrabold' : 'font-semibold'}`}
    >
      {children}
    </th>
  );
}

function StickyTh({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <th
      style={style}
      className="sticky top-0 z-20 bg-darkgrey text-white px-2 py-2 text-left font-heading font-semibold text-[11px] leading-tight uppercase tracking-wide align-top whitespace-normal break-words shadow-[0_2px_4px_-1px_rgba(0,0,0,0.35)]"
    >
      {children}
    </th>
  );
}

function Td({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <td className={`px-2 py-2 align-top text-ink border-t border-bord text-[12px] ${className}`}>
      {children}
    </td>
  );
}

function StickyTd({
  children, style, className = '',
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
  className?: string;
}) {
  return (
    <td
      style={style}
      className={`sticky z-10 bg-card dark:bg-page px-2 py-2 align-top text-ink border-t border-bord text-[12px] ${className}`}
    >
      {children}
    </td>
  );
}
