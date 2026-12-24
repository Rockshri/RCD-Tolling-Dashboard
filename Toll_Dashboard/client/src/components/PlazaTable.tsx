import { useAutoAnimate } from '@formkit/auto-animate/react';
import type { FiltersResponse, PlazaRow } from '../lib/api';
import { useFilters, type FilterKey } from '../lib/useFilters';
import {
  COLUMN_CATALOGUE, type CivilSubphaseKey, type ColumnDef, type ColumnKey, renderCell,
} from './columnCatalogue';

type Props = {
  rows: PlazaRow[];
  filters: FiltersResponse;
  onRowClick: (id: number) => void;
  /**
   * The ordered list of column keys to show, in CATALOGUE order. The S.No
   * positional column is always rendered first and does not come from the
   * catalogue. The default view ships 16 columns (15 CR-04 defaults + Remark).
   */
  visibleKeys: ColumnKey[];
  /** Fired by the Photo column's "View photo" button. */
  onOpenPhoto?: (plazaId: number) => void;
  /** Fired when an inline civil sub-phase cell commits a new value. */
  onSubphaseSave?: (plazaId: number, field: CivilSubphaseKey, value: string | null) => void;
};

// Preserves the catalogue's fixed display order regardless of toggle order
// stored in prefs. Prefs track MEMBERSHIP, not sequence.
function orderedVisibleColumns(visibleKeys: ColumnKey[]): ColumnDef[] {
  const set = new Set(visibleKeys);
  return COLUMN_CATALOGUE.filter((c) => set.has(c.key));
}

// Columns that carry a quick-filter dropdown directly in their header. Each
// entry maps the table column to the URL filter it writes to, plus the
// options list built from the server's /filters response. The same URL
// state powers the main FilterBar, so filtering from either place stays
// in sync.
type HeaderFilterOption = { value: string; label: string };
type HeaderFilterDef = {
  filterKey: FilterKey;
  options: (f: FiltersResponse) => HeaderFilterOption[];
};
const HEADER_FILTERS: Partial<Record<ColumnKey, HeaderFilterDef>> = {
  division: {
    filterKey: 'division',
    options: (f) => f.divisions.map((d) => ({ value: String(d.id), label: d.name })),
  },
  agency: {
    filterKey: 'agency',
    options: (f) => [
      ...f.agencyOptions.map((a) => ({ value: a, label: a })),
      { value: 'none', label: 'Not set' },
    ],
  },
  plazaType: {
    filterKey: 'plazaType',
    options: (f) =>
      f.plazaTypes.map((t) => ({
        value: t.type === 'Not specified' ? 'none' : t.type,
        label: t.type,
      })),
  },
  forestIssue: {
    filterKey: 'forestIssue',
    options: () => [
      { value: 'Yes', label: 'Yes' },
      { value: 'No', label: 'No' },
      { value: 'none', label: 'Not recorded' },
    ],
  },
};

export function PlazaTable({ rows, filters, onRowClick, visibleKeys, onOpenPhoto, onSubphaseSave }: Props) {
  const { state, set } = useFilters();
  // CR-UI Phase A: AutoAnimate on the register body so rows fade in/out
  // when filters change. Respects prefers-reduced-motion automatically.
  const [tbodyRef] = useAutoAnimate<HTMLTableSectionElement>();
  const [mobileListRef] = useAutoAnimate<HTMLUListElement>();

  if (rows.length === 0) {
    return (
      <div className="glass rounded-2xl p-10 text-center">
        <div className="text-4xl mb-2" aria-hidden>📭</div>
        <p className="text-grey text-base font-semibold">No toll plazas match the current filters.</p>
      </div>
    );
  }
  const cols = orderedVisibleColumns(visibleKeys);
  // Keep sticky header + support horizontal scroll by giving the table its
  // own scroll box. Browsers clamp overflow-y to auto when overflow-x is auto,
  // so trying to keep page-level sticky alongside an overflow-x wrapper never
  // works. Instead, the wrapper is both-axis scrollable with a max-height, and
  // the <th> cells are `sticky top-0` — pinned to the top of the wrapper. The
  // user scrolls rows inside the box; the header stays in place.
  //
  // CR (2026-12-16): max-height bumped to show more rows at once. The
  // responsive clamp() gives mobile/laptop viewports a sensible minimum
  // without ever cropping the sticky header on very short screens.
  const snoMin = 48;
  const tableMinWidth = snoMin + cols.reduce((a, c) => a + c.minWidthPx, 0);
  return (
    <div className="glass rounded-2xl overflow-hidden">
      <div
        className="hidden lg:block overflow-auto rounded-2xl"
        style={{ maxHeight: 'clamp(420px, calc(100vh - 120px), 1400px)' }}
      >
        <table
          className="text-[13px] table-fixed border-separate border-spacing-0"
          style={{ minWidth: `${tableMinWidth}px`, width: '100%' }}
        >
          <colgroup>
            <col style={{ width: `${snoMin}px` }} />{/* S.No positional */}
            {cols.map((c) => (
              <col key={c.key} style={{ width: `${c.minWidthPx}px` }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <Th>S.No</Th>
              {cols.map((c) => (
                <HeaderCell
                  key={c.key}
                  col={c}
                  filters={filters}
                  activeValue={headerFilterValue(c.key, state)}
                  onChangeFilter={(v) => {
                    const def = HEADER_FILTERS[c.key];
                    if (def) set(def.filterKey, v);
                  }}
                />
              ))}
            </tr>
          </thead>
          <tbody ref={tbodyRef}>
            {rows.map((r, idx) => (
              // CR-UI Phase C: zebra striping with the muted surface token
              // (hex #F8FAFC, 50% transparent so it stays subtle in dark mode too).
              <tr
                key={r.id}
                onClick={() => onRowClick(r.id)}
                className={`cursor-pointer transition-colors hover:bg-accent/15 ${idx % 2 === 1 ? 'bg-black/[0.03] dark:bg-white/[0.04]' : ''}`}
              >
                <Td mono bold nowrap>{idx + 1}</Td>
                {cols.map((c) => (
                  <Td key={c.key} mono={c.mono} nowrap={c.nowrap}>
                    {renderCell(c.key, r, filters, { onOpenPhoto, onSubphaseSave })}
                  </Td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile/tablet: card variant — labelled rows in catalogue order. */}
      <ul ref={mobileListRef} className="lg:hidden divide-y divide-bord">
        {rows.map((r, idx) => (
          <li key={r.id} onClick={() => onRowClick(r.id)} className="p-4 cursor-pointer hover:bg-white/20 dark:hover:bg-white/5 transition">
            <div className="flex items-start gap-3">
              <span className="num shrink-0 w-9 h-9 flex items-center justify-center text-sm font-bold bg-accent/15 text-accent rounded-lg">
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1 space-y-2">
                {cols.map((c) => (
                  <div key={c.key} className="text-sm">
                    <span className="font-bold text-grey text-xs block uppercase tracking-wider">{c.label}</span>
                    <div className={`text-ink break-words text-base ${c.mono ? 'num' : ''}`}>
                      {renderCell(c.key, r, filters, { onOpenPhoto, onSubphaseSave })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Resolve the currently-active header filter value for a given column from
// the useFilters state. Returns undefined when the column has no header
// filter OR the filter is not set.
function headerFilterValue(
  colKey: ColumnKey,
  state: ReturnType<typeof useFilters>['state'],
): string | undefined {
  const def = HEADER_FILTERS[colKey];
  if (!def) return undefined;
  return state[def.filterKey];
}

function HeaderCell({
  col, filters, activeValue, onChangeFilter,
}: {
  col: ColumnDef;
  filters: FiltersResponse;
  activeValue: string | undefined;
  onChangeFilter: (v: string | undefined) => void;
}) {
  const filterDef = HEADER_FILTERS[col.key];
  if (!filterDef) return <Th>{col.label}</Th>;

  const options = filterDef.options(filters);
  const active = activeValue != null && activeValue !== '';
  return (
    <Th>
      <div className="flex flex-col gap-1">
        <span className="truncate">{col.label}</span>
        <select
          aria-label={`Filter by ${col.label}`}
          value={activeValue ?? ''}
          // Stop click/keydown propagating so the native select interaction
          // doesn't trigger any ancestor (row click handlers in the body,
          // sticky-header focus scrolls, etc.).
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onChangeFilter(e.target.value === '' ? undefined : e.target.value)}
          className={`w-full rounded px-1.5 py-0.5 text-[11px] font-semibold normal-case tracking-normal
            bg-white/15 border text-white hover:bg-white/25 focus:outline-none focus:ring-1 focus:ring-white/60
            ${active ? 'border-white/80' : 'border-white/30'}`}
        >
          <option value="" className="text-ink">All</option>
          {options.map((o) => (
            <option key={o.value} value={o.value} className="text-ink">
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </Th>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  // Solid dark-grey header (bg-darkgrey = #2b333d) with white text. White on
  // this gives ~12:1 contrast — well above WCAG AA. Sticky to the TOP of the
  // scroll box (top: 0), not the page header, because the enclosing wrapper is
  // now the scroll container. `align-top` so columns with a filter dropdown
  // beneath the label line up with plain-label columns at the baseline of
  // the text.
  return (
    <th
      className="sticky top-0 z-10 bg-darkgrey text-white px-2 py-2 text-left font-heading font-semibold text-[11px] leading-tight uppercase tracking-wide align-top whitespace-normal break-words shadow-[0_2px_4px_-1px_rgba(0,0,0,0.35)] first:rounded-tl-2xl last:rounded-tr-2xl"
    >
      {children}
    </th>
  );
}

function Td({
  children, bold, mono, nowrap,
}: {
  children: React.ReactNode;
  bold?: boolean;
  mono?: boolean;
  nowrap?: boolean;
}) {
  const wrapCls = nowrap
    ? 'whitespace-nowrap overflow-hidden text-ellipsis'
    : 'whitespace-normal break-words';
  return (
    <td
      className={`px-2 py-2 align-top text-ink border-t border-bord ${bold ? 'font-semibold' : ''} ${mono ? 'num' : ''} ${wrapCls}`}
    >
      {children}
    </td>
  );
}
