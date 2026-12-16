import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { SummaryResponse } from '../lib/api';
import { useFilters, type FilterKey } from '../lib/useFilters';
import { NOT_ASSIGNED, STATUS_FIELD_LABELS } from '../lib/labels';
import {
  useGetChartsQuery,
  useGetPlazasByTypeQuery,
  type FilterParams,
} from '../store/api';

// CR-UI Phase A: gentle entrance for each chart card (opacity + small y
// offset). Keeps the spec §4 "smooth chart entrance animations" promise
// without animating internal chart values.
const chartCardEntrance = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.28, ease: 'easeOut' as const },
};

type PerCircleRow = {
  circle_id: number;
  circle_name: string;
  zone_name: string;
  n: number;
};

type ChartsData = {
  // perDivision kept on the server response but unused on the client (Change 2026-11-03).
  perDivision?: Array<{ division: string; civil_label: string; tone: string; n: number }>;
  typeMix: Array<{ type: string; n: number }>;
  perCircle: PerCircleRow[];
};

type TypePlazas = {
  type: string;
  rows: Array<{ id: number; plazaCode: string | null; roadName: string; divisionName: string | null }>;
};

const TONE_HEX: Record<string, string> = {
  done: '#17803d', progress: '#b3630c', pending: '#b32219', not_feasible: '#2b333d', neutral: '#5a6773',
};

const PALETTE = ['#1e6ac6', '#17803d', '#b3630c', '#b32219', '#2b333d', '#5a6773', '#4a90d9', '#5e3a9a', '#8a7a0b'];

// Per-zone colour so circles under the same zone share a hue in the chart.
const ZONE_HEX: Record<string, string> = {
  'North Bihar Zone': '#1e6ac6',
  'South Bihar Zone': '#17803d',
  'Seemanchal Zone':  '#b3630c',
};

type Props = {
  cards: SummaryResponse['cards'];
  // Shared filter params. Dashboard builds this once (including the
  // excludeCivilTone=not_feasible flag) and the Charts component threads it
  // through to both the /charts and /plazas-by-type queries.
  apiParams: FilterParams;
  onOpenPlaza: (id: number) => void;
};

export function Charts({ cards, apiParams, onOpenPlaza }: Props) {
  const [selectedType, setSelectedType] = useState<{ label: string; raw: string } | null>(null);

  // RTK Query — kept untyped at the call site so the generic ChartsData
  // type from this file still satisfies the chart renderers below.
  const chartsQ = useGetChartsQuery(apiParams);
  const data: ChartsData | null = chartsQ.data ?? null;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-6" aria-label="Charts">
      <motion.div {...chartCardEntrance} className="glass rounded-xl p-4 lg:col-span-1">
        <h3 className="font-heading font-semibold text-sm uppercase tracking-wide text-grey mb-3">
          Pipeline (counts)
        </h3>
        <Pipeline cards={cards} />
      </motion.div>
      <motion.div
        {...chartCardEntrance}
        transition={{ ...chartCardEntrance.transition, delay: 0.06 }}
        className="glass rounded-xl p-4 lg:col-span-2"
      >
        <h3 className="font-heading font-semibold text-sm uppercase tracking-wide text-grey mb-3">
          Plaza type mix
        </h3>
        {data
          ? <TypeMix rows={data.typeMix} onPick={(label, raw) => setSelectedType({ label, raw })} />
          : <Skeleton rows={4} />}
      </motion.div>
      {/* CR-06: plazas-per-circle aggregation. Spans the row so 11 circles
          have enough width. Clicking a bar applies the Circle filter. */}
      <motion.div
        {...chartCardEntrance}
        transition={{ ...chartCardEntrance.transition, delay: 0.12 }}
        className="glass rounded-xl p-4 lg:col-span-3"
      >
        <h3 className="font-heading font-semibold text-sm uppercase tracking-wide text-grey mb-3">
          Plazas by Circle
        </h3>
        {data
          ? <PerCircle rows={data.perCircle} />
          : <Skeleton rows={4} />}
      </motion.div>
      <PlazasOfTypeModal
        selected={selectedType}
        apiParams={apiParams}
        onClose={() => setSelectedType(null)}
        onOpenPlaza={(id) => { setSelectedType(null); onOpenPlaza(id); }}
      />
    </section>
  );
}

function PerCircle({ rows }: { rows: PerCircleRow[] }) {
  const { set } = useFilters();
  if (!rows.length) {
    return <div className="text-sm text-grey">No plazas match the current filters.</div>;
  }
  const maxN = Math.max(1, ...rows.map((r) => r.n));
  const CHART_HEIGHT = 200;
  const PLOT_HEIGHT = CHART_HEIGHT - 24;
  return (
    <div>
      <div className="flex items-end gap-2" style={{ height: `${CHART_HEIGHT}px` }}>
        {rows.map((r, i) => {
          const h = (r.n / maxN) * PLOT_HEIGHT;
          const colour = ZONE_HEX[r.zone_name] ?? '#5a6773';
          const unassigned = r.circle_id === 0;
          return (
            <button
              key={r.circle_id || r.circle_name}
              type="button"
              title={`${r.circle_name} (${r.zone_name}): ${r.n}`}
              onClick={() => { if (!unassigned) set('circle', String(r.circle_id)); }}
              disabled={unassigned}
              className="group relative flex-1 flex flex-col justify-end items-center h-full min-w-0 hover:z-10 disabled:cursor-default"
            >
              <div className="num font-semibold text-ink text-xs mb-1 transition group-hover:scale-110">{r.n}</div>
              {/* CR-UI follow-up: hover popover shows zone context. */}
              <span
                aria-hidden
                className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150 bg-ink text-white text-[10px] font-semibold px-2 py-1 rounded shadow-md whitespace-nowrap"
              >
                {r.circle_name} · {r.n}
              </span>
              {/* CR-UI Phase B: grow each bar from 0 to its target height. */}
              <motion.div
                className="w-full rounded-t group-hover:brightness-125 transition-[filter] duration-150"
                initial={{ height: 0 }}
                animate={{ height: h }}
                transition={{ duration: 0.4, ease: 'easeOut', delay: 0.03 * i }}
                style={{ backgroundColor: colour }}
              />
            </button>
          );
        })}
      </div>
      <div className="border-t border-bord mt-1" />
      <div className="flex gap-2 mt-2">
        {rows.map((r) => (
          <div
            key={`${r.circle_id || r.circle_name}-lbl`}
            className="flex-1 text-[10px] text-grey text-center leading-tight break-words min-w-0"
          >
            {r.circle_name}
          </div>
        ))}
      </div>
      {/* Legend — one swatch per distinct zone that appears in the data. */}
      <div className="flex flex-wrap gap-3 mt-3 text-[11px] text-grey">
        {Array.from(new Set(rows.map((r) => r.zone_name))).map((z) => (
          <span key={z} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block w-3 h-3 rounded-sm"
              style={{ backgroundColor: ZONE_HEX[z] ?? '#5a6773' }}
            />
            {z}
          </span>
        ))}
      </div>
    </div>
  );
}

function Skeleton({ rows }: { rows: number }) {
  // CR-UI Phase B: shimmer skeleton (class defined in index.css).
  return (
    <div className="space-y-2" aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-5 rounded skeleton" />
      ))}
    </div>
  );
}

function Pipeline({ cards }: { cards: SummaryResponse['cards'] }) {
  const STAGES: Array<{ key: string; label: string; filter: FilterKey }> = [
    { key: 'civil', label: STATUS_FIELD_LABELS.civil, filter: 'civil' },
    { key: 'layout', label: STATUS_FIELD_LABELS.layout, filter: 'layout' },
    { key: 'system_integrator', label: STATUS_FIELD_LABELS.system_integrator, filter: 'si' },
    { key: 'toll_notification', label: STATUS_FIELD_LABELS.toll_notification, filter: 'notification' },
    { key: 'toll_operator', label: STATUS_FIELD_LABELS.toll_operator, filter: 'operator' },
  ];
  const { set } = useFilters();
  const rowsByField: Record<string, SummaryResponse['cards'][number]['rows']> = {};
  for (const c of cards) rowsByField[c.field] = c.rows;

  const CHART_HEIGHT = 200;
  const PLOT_HEIGHT = CHART_HEIGHT - 24;
  const columns = STAGES.map((s) => {
    const rows = rowsByField[s.key] ?? [];
    const total = rows.reduce((a, r) => a + r.n, 0);
    return { stage: s, rows, total };
  });
  const maxTotal = Math.max(1, ...columns.map((c) => c.total));

  return (
    <div>
      <div className="flex items-end gap-2" style={{ height: `${CHART_HEIGHT}px` }}>
        {columns.map(({ stage: s, rows, total }, colIdx) => {
          const columnHeightPx = (total / maxTotal) * PLOT_HEIGHT;
          return (
            <div key={s.key} className="flex-1 flex flex-col items-center justify-end h-full min-w-0">
              <div className="num font-semibold text-ink text-xs mb-1">{total}</div>
              {/* CR-UI Phase B: grow the column from 0 to its target height. */}
              <motion.div
                className="w-full flex flex-col-reverse rounded-t-lg overflow-hidden bg-black/10 dark:bg-white/10"
                initial={{ height: 0 }}
                animate={{ height: columnHeightPx }}
                transition={{ duration: 0.35, ease: 'easeOut', delay: 0.05 * colIdx }}
                style={{ minHeight: total > 0 ? 2 : 0 }}
              >
                {rows.filter((r) => r.n > 0).map((r) => (
                  // CR-UI follow-up: hover highlight + value pop. The <button>
                  // is the group; a popover with the count fades in above it.
                  <button
                    key={String(r.statusId) + r.label}
                    title={`${r.label ?? 'Not updated'}: ${r.n}`}
                    onClick={() => set(s.filter, r.statusId == null ? 'none' : String(r.statusId))}
                    style={{
                      height: `${(r.n / Math.max(1, total)) * 100}%`,
                      backgroundColor: TONE_HEX[r.tone ?? 'neutral'],
                    }}
                    className="group relative w-full block hover:brightness-125 hover:z-10 transition-[filter] duration-150"
                  >
                    <span
                      aria-hidden
                      className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-7 opacity-0 group-hover:opacity-100 transition-opacity duration-150 bg-ink text-white text-[10px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap shadow-md"
                    >
                      {r.label ?? 'Not updated'}: {r.n}
                    </span>
                  </button>
                ))}
              </motion.div>
            </div>
          );
        })}
      </div>
      <div className="border-t border-bord mt-1" />
      <div className="flex gap-2 mt-2">
        {STAGES.map((s) => (
          <div
            key={s.key}
            className="flex-1 text-[10px] text-grey text-center leading-tight break-words min-w-0"
          >
            {s.label}
          </div>
        ))}
      </div>
    </div>
  );
}

function TypeMix({ rows, onPick }: { rows: ChartsData['typeMix']; onPick: (label: string, raw: string) => void }) {
  const total = rows.reduce((a, r) => a + r.n, 0);
  // `rows[i].type` is the display label (empty text → 'Not specified' from the server).
  // For the lookup we pass the raw label back to the server; the server treats 'Not specified' as NULL/empty.
  return (
    <div>
      {/* Slightly taller bar + visible overflow so the hover popover isn't clipped. */}
      <div className="h-5 relative flex rounded-md bg-black/10 dark:bg-white/10 mb-3">
        {rows.slice(0, 9).map((r, i) => {
          const widthPct = (r.n / Math.max(1, total)) * 100;
          return (
            <motion.button
              key={r.type}
              type="button"
              title={`${r.type}: ${r.n}`}
              onClick={() => onPick(r.type, r.type)}
              // CR-UI Phase B: each slice grows from 0 to its share.
              initial={{ width: 0 }}
              animate={{ width: `${widthPct}%` }}
              transition={{ duration: 0.4, ease: 'easeOut', delay: 0.04 * i }}
              style={{ backgroundColor: PALETTE[i % PALETTE.length] }}
              className="group relative first:rounded-l-md last:rounded-r-md hover:brightness-125 hover:z-10 transition-[filter] duration-150"
              aria-label={`Open plazas of type ${r.type}`}
            >
              {/* CR-UI follow-up: floating value label on hover. */}
              <span
                aria-hidden
                className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-8 opacity-0 group-hover:opacity-100 transition-opacity duration-150 bg-ink text-white text-[10px] font-semibold px-2 py-1 rounded shadow-md whitespace-nowrap max-w-[220px] truncate"
              >
                {r.type}: {r.n}
              </span>
            </motion.button>
          );
        })}
      </div>
      <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1 text-sm">
        {rows.slice(0, 9).map((r, i) => (
          <li key={r.type}>
            <button
              type="button"
              onClick={() => onPick(r.type, r.type)}
              className="w-full flex items-center gap-2 min-w-0 py-1 px-1 rounded hover:bg-page text-left"
              title={`${r.type} — click to see roads (${r.n})`}
            >
              <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: PALETTE[i % PALETTE.length] }} />
              <span className="truncate text-ink underline-offset-2 group-hover:underline">{r.type}</span>
              <span className="num text-grey ml-auto">{r.n}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlazasOfTypeModal({
  selected, apiParams, onClose, onOpenPlaza,
}: {
  selected: { label: string; raw: string } | null;
  apiParams: FilterParams;
  onClose: () => void;
  onOpenPlaza: (id: number) => void;
}) {
  const dlgRef = useRef<HTMLDialogElement | null>(null);

  // RTK Query: skip until a type slice is actually selected. The response
  // is cached per (filters, type) tuple so reopening the same slice is
  // free.
  const typeQ = useGetPlazasByTypeQuery(
    selected ? { ...apiParams, type: selected.raw } : ({ type: '' } as FilterParams & { type: string }),
    { skip: !selected },
  );
  const data = selected ? (typeQ.data ?? null) : null;
  const loading = typeQ.isFetching;

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (selected && !dlg.open) {
      dlg.showModal();
      document.body.style.overflow = 'hidden';
    } else if (!selected && dlg.open) {
      dlg.close();
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [selected]);

  function onBackdropClick(e: React.MouseEvent<HTMLDialogElement>) {
    if (e.target === dlgRef.current) onClose();
  }

  return (
    <dialog
      ref={dlgRef}
      aria-labelledby="type-modal-title"
      className="plaza-modal p-0 rounded-lg w-[min(640px,calc(100vw-32px))] max-h-[85vh] max-w-none bg-card text-ink border border-bord backdrop:bg-black/50"
      onClose={onClose}
      onClick={onBackdropClick}
    >
      <div className="flex flex-col max-h-[85vh]">
        <div className="sticky top-0 bg-header text-white px-5 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-white/70 uppercase tracking-wide">Plaza type</div>
            <h2 id="type-modal-title" className="font-heading font-semibold text-base leading-tight break-words">
              {selected?.label ?? ''}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-white/80 hover:text-white text-xl leading-none shrink-0"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading && <div className="p-5 text-grey">Loading…</div>}
          {!loading && data && (
            <>
              <div className="px-5 py-2 text-xs text-grey border-b border-bord">
                {data.rows.length} {data.rows.length === 1 ? 'plaza' : 'plazas'} match the current filters
              </div>
              {data.rows.length === 0 ? (
                <div className="p-5 text-grey">No plazas of this type under the current filters.</div>
              ) : (
                <ul className="divide-y divide-bord">
                  {data.rows.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => onOpenPlaza(r.id)}
                        className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-page"
                      >
                        <span className="font-semibold text-sm text-ink shrink-0 w-28 truncate">
                          {r.plazaCode?.trim() || <span className="text-grey">{NOT_ASSIGNED}</span>}
                        </span>
                        <span className="flex-1 min-w-0 text-sm text-ink truncate" title={r.roadName}>
                          {r.roadName}
                        </span>
                        <span className="text-xs text-grey shrink-0">{r.divisionName ?? '—'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
