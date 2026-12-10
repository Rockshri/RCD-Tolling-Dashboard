import { useAutoAnimate } from '@formkit/auto-animate/react';
import type { FiltersResponse, PlazaRow } from '../lib/api';
import {
  COLUMN_CATALOGUE, type ColumnDef, type ColumnKey, renderCell,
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
};

// Preserves the catalogue's fixed display order regardless of toggle order
// stored in prefs. Prefs track MEMBERSHIP, not sequence.
function orderedVisibleColumns(visibleKeys: ColumnKey[]): ColumnDef[] {
  const set = new Set(visibleKeys);
  return COLUMN_CATALOGUE.filter((c) => set.has(c.key));
}

export function PlazaTable({ rows, filters, onRowClick, visibleKeys, onOpenPhoto }: Props) {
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
  // user scrolls rows inside the box; the header stays in place. A horizontal
  // scrollbar appears only when the sum of column min-widths exceeds the
  // box's width (so the default 16 columns don't trigger it on 1280 px+).
  const snoMin = 48;
  const tableMinWidth = snoMin + cols.reduce((a, c) => a + c.minWidthPx, 0);
  return (
    <div className="glass rounded-2xl overflow-hidden">
      <div
        className="hidden lg:block overflow-auto rounded-2xl"
        style={{ maxHeight: 'calc(100vh - 180px)' }}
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
              {cols.map((c) => <Th key={c.key}>{c.label}</Th>)}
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
                    {renderCell(c.key, r, filters, { onOpenPhoto })}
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
                      {renderCell(c.key, r, filters, { onOpenPhoto })}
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

function Th({ children }: { children: React.ReactNode }) {
  // Solid dark-grey header (bg-darkgrey = #2b333d) with white text. White on
  // this gives ~12:1 contrast — well above WCAG AA. Sticky to the TOP of the
  // scroll box (top: 0), not the page header, because the enclosing wrapper is
  // now the scroll container.
  return (
    <th
      className="sticky top-0 z-10 bg-darkgrey text-white px-2 py-2 text-left font-heading font-semibold text-[11px] leading-tight uppercase tracking-wide align-bottom whitespace-normal break-words shadow-[0_2px_4px_-1px_rgba(0,0,0,0.35)] first:rounded-tl-2xl last:rounded-tr-2xl"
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
