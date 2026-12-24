import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Download } from 'lucide-react';
import { Header } from '../components/Header';
import { FilterBar } from '../components/FilterBar';
import { FilterChips } from '../components/FilterChips';
import { KpiStrip } from '../components/KpiStrip';
import { StatusCards } from '../components/StatusCards';
import { Charts } from '../components/Charts';
import { PlazaTable } from '../components/PlazaTable';
import { PlazaDetailModal } from '../components/PlazaDetailModal';
import { BulkUploadModal } from '../components/BulkUploadModal';
import { CustomizeColumnsPanel } from '../components/CustomizeColumnsPanel';
import { NotFeasibleToggle } from '../components/NotFeasibleToggle';
import { GeoPhotoViewerModal } from '../components/GeoPhotoViewerModal';
import { COLUMN_CATALOGUE } from '../components/columnCatalogue';
import { useColumnPrefs } from '../lib/useColumnPrefs';
import type { PlazasResponse } from '../lib/api';
import { useFilters } from '../lib/useFilters';
import { rememberDashboardSearch } from '../lib/dashboardReturn';
import {
  api,
  useDeleteAllPlazasMutation,
  useUpdatePlazaSubphasesMutation,
  useGetFiltersQuery,
  useGetPlazasQuery,
  useGetSummaryQuery,
} from '../store/api';
import { useAppDispatch } from '../store';
import { useAuth } from '../lib/auth';

export function Dashboard() {
  const { queryString, state, clearAll } = useFilters();
  const [selected, setSelected] = useState<number | null>(null);
  const [photoFor, setPhotoFor] = useState<number | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [showNF, setShowNF] = useState(false);
  const columnPrefs = useColumnPrefs();
  const reduced = useReducedMotion();
  const dispatch = useAppDispatch();
  const { me } = useAuth();
  const [deleteAllPlazas, { isLoading: deletingAll }] = useDeleteAllPlazasMutation();
  const [updateSubphases] = useUpdatePlazaSubphasesMutation();
  const canWrite = me?.role === 'editor' || me?.role === 'admin';
  const onSubphaseSave = canWrite
    ? (plazaId: number, field: 'civilEw' | 'civilGsb' | 'civilDlc' | 'civilPqc', value: string | null) => {
        void updateSubphases({ id: plazaId, patch: { [field]: value } }).unwrap().catch((e) => {
          window.alert('Save failed: ' + ((e as { data?: { error?: string } })?.data?.error ?? 'unknown error'));
        });
      }
    : undefined;

  const sectionMotion = reduced
    ? {}
    : {
        initial: { opacity: 0, y: 8 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, margin: '-40px' },
        transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
      };

  // Persist dashboard filter URL so returning from Add/Edit restores the same view.
  useEffect(() => { rememberDashboardSearch(queryString); }, [queryString]);

  // Base params that every /summary, /plazas and /charts call shares. The
  // NF-excluding flag is always on for the main register and the charts —
  // the dedicated "Show Not Feasible" table below opts out by overriding
  // the `civil` filter with the NF status id.
  const excludedParams = useMemo(
    () => ({ ...state, excludeCivilTone: 'not_feasible' as const }),
    [state],
  );

  // `excludedQS` is still needed for the Export Excel <a href>. The RTK
  // Query hooks don't need it — they consume the params object directly.
  const excludedQS = useMemo(() => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(excludedParams)) {
      if (v !== undefined && v !== '' && v !== null) p.set(k, String(v));
    }
    const s = p.toString();
    return s ? `?${s}` : '';
  }, [excludedParams]);

  // ── Server data via RTK Query ─────────────────────────────────────────
  const filtersQ = useGetFiltersQuery();
  const summaryQ = useGetSummaryQuery(excludedParams);
  const plazasQ = useGetPlazasQuery({ ...excludedParams, pageSize: 500 });

  const filters = filtersQ.data;
  const summary = summaryQ.data;
  const list = plazasQ.data ?? null;
  const refreshing = summaryQ.isFetching || plazasQ.isFetching;

  // Resolve the Not Feasible civil status id so the dedicated NF list has
  // the right filter value.
  const nfId = useMemo(() => {
    const opt = filters?.statusOptions.civil.find((o) => o.tone === 'not_feasible');
    return opt ? opt.id : null;
  }, [filters]);

  const nfParams = useMemo(
    () => ({
      ...state,
      civil: nfId != null ? String(nfId) : undefined,
      pageSize: 500,
    }),
    [state, nfId],
  );
  const nfListQ = useGetPlazasQuery(nfParams, {
    skip: !showNF || nfId == null,
  });
  const nfList: PlazasResponse | null = nfListQ.data ?? null;

  // After a successful bulk upload, invalidate every tag whose data could
  // have changed — RTK Query refetches each hook that `providesTags` them.
  // Replaces the old `reloadKey` counter.
  const onImported = () => {
    dispatch(api.util.invalidateTags(['Filters', 'Summary', 'Plazas', 'Charts']));
  };

  if (!filters) {
    return (
      <div className="min-h-full">
        <div className="h-20" style={{ background: 'var(--header-gradient)' }} />
        <main className="max-w-[1400px] mx-auto px-6 py-6">
          <div className="h-32 rounded-2xl glass" />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-full relative">
      {/* Decorative colour orbs behind every dashboard — adds depth to the
          glass surfaces without interfering with content. */}
      <Orbs />

      <Header
        dataAsOf={summary?.dataAsOf ?? null}
        showAdd
        onUploadClick={() => setUploadOpen(true)}
      />
      <main className="relative mx-auto px-4 lg:px-6 py-6 max-w-[1400px]">
        <motion.div {...sectionMotion}>
          {summary
            ? <KpiStrip kpis={summary.totalKpis} title="Totals" subtitle="across all plazas — unaffected by filters" />
            : <KpiSkeleton title="Totals" />}
        </motion.div>
        <motion.div {...sectionMotion}><FilterBar filters={filters} /></motion.div>
        <FilterChips filters={filters} />
        <motion.div {...sectionMotion}>
          {summary
            ? <KpiStrip
                kpis={summary.kpis}
                title="Filtered"
                subtitle={queryString ? 'showing only plazas matching the active filters (Not Feasible excluded)' : 'no filters applied (Not Feasible excluded)'}
              />
            : <KpiSkeleton title="Filtered" />}
        </motion.div>
        <motion.div {...sectionMotion}>
          {summary ? <StatusCards cards={summary.cards} filters={filters} /> : <CardsSkeleton />}
        </motion.div>
        <motion.div {...sectionMotion}>
          {summary && <Charts cards={summary.cards} apiParams={excludedParams} onOpenPlaza={setSelected} />}
        </motion.div>

        <RegisterHeading
          list={list}
          refreshing={refreshing}
          onClear={clearAll}
          columnPrefs={columnPrefs}
          exportQueryString={excludedQS}
        />
        {me?.role === 'admin' && (
          <div className="flex justify-end -mt-2 mb-2">
            <button
              disabled={deletingAll}
              onClick={async () => {
                const typed = window.prompt('This permanently deletes ALL toll plazas and their uploaded files. Type DELETE to confirm.');
                if (typed !== 'DELETE') return;
                try {
                  const r = await deleteAllPlazas().unwrap();
                  window.alert(`Deleted ${r.deletedCount} plaza(s).`);
                } catch (e) {
                  window.alert('Delete failed: ' + ((e as { data?: { error?: string } })?.data?.error ?? 'unknown error'));
                }
              }}
              className="text-xs border border-bad text-bad font-semibold px-3 py-1.5 rounded hover:bg-bad hover:text-white disabled:opacity-50"
            >
              {deletingAll ? 'Deleting all…' : 'Delete all plazas (admin)'}
            </button>
          </div>
        )}
        {list && (
          <motion.div {...sectionMotion}>
            <PlazaTable
              rows={list.rows}
              filters={filters}
              onSubphaseSave={onSubphaseSave}
              onRowClick={(id) => setSelected(id)}
              visibleKeys={columnPrefs.keys}
              onOpenPhoto={(id) => setPhotoFor(id)}
            />
          </motion.div>
        )}
        {summary && (
          <NotFeasibleToggle
            totalNotFeasible={summary.totalKpis.notFeasible}
            active={showNF}
            onToggle={() => setShowNF((v) => !v)}
          />
        )}

        {/* Dedicated Not Feasible section — only visible when the toggle is on. */}
        <AnimatePresence initial={false}>
          {showNF && nfId != null && (
            <motion.section
              key="nf-section"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="mt-6 glass rounded-2xl p-4 md:p-5 relative overflow-hidden"
              aria-label="Not Feasible plazas"
            >
              <header className="flex items-center justify-between flex-wrap gap-3 mb-3">
                <h2 className="font-heading font-semibold text-ink text-xl inline-flex items-center gap-2">
                  <span className="inline-block h-2 w-2 rounded-full bg-bad" aria-hidden />
                  Not Feasible plazas
                  {nfList && (
                    <span className="ml-1 text-sm font-normal text-grey">
                      ({nfList.rows.length} of {nfList.total})
                    </span>
                  )}
                </h2>
                <button
                  onClick={() => setShowNF(false)}
                  className="text-sm font-semibold text-grey hover:text-ink transition"
                >
                  Close ✕
                </button>
              </header>
              {nfList ? (
                <PlazaTable
                  rows={nfList.rows}
                  filters={filters}
                  onSubphaseSave={onSubphaseSave}
                  onRowClick={(id) => setSelected(id)}
                  visibleKeys={columnPrefs.keys}
                  onOpenPhoto={(id) => setPhotoFor(id)}
                />
              ) : (
                <div className="h-40 rounded-xl glass-soft flex items-center justify-center text-grey">
                  Loading Not Feasible plazas…
                </div>
              )}
            </motion.section>
          )}
        </AnimatePresence>
      </main>
      <PlazaDetailModal
        plazaId={selected}
        filters={filters}
        onClose={() => setSelected(null)}
      />
      <GeoPhotoViewerModal
        plazaId={photoFor}
        onClose={() => setPhotoFor(null)}
      />
      <BulkUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onImported={onImported}
      />
    </div>
  );
}

function RegisterHeading({
  list, refreshing, onClear, columnPrefs, exportQueryString,
}: {
  list: PlazasResponse | null;
  refreshing: boolean;
  onClear: () => void;
  columnPrefs: ReturnType<typeof useColumnPrefs>;
  // Query string already carrying the active filters + excludeCivilTone — the
  // Export Excel link appends `cols=` to it so the downloaded workbook matches
  // what's on screen.
  exportQueryString: string;
}) {
  // CR-UI (2026-12-10): Export the on-screen register to .xlsx. The server
  // honours the same filters as the live list and renders the ticked columns
  // from Customize Columns in CATALOGUE order.
  const sep = exportQueryString ? '&' : '?';
  const exportHref = `/api/export/plazas.xlsx${exportQueryString}${sep}cols=${columnPrefs.keys.join(',')}`;
  const hasRows = (list?.total ?? 0) > 0;
  return (
    <div className="flex items-center justify-between gap-3 flex-wrap mt-4 mb-3">
      <div className="min-w-0">
        <h2 className="font-heading font-semibold text-ink text-xl">
          Register
          {list && (
            <span className="ml-2 text-sm font-normal text-grey">
              Showing <span className="font-semibold text-ink">{list.rows.length}</span> of <span className="font-semibold text-ink">{list.total}</span>
              <span className="ml-2 text-xs text-grey">(Not Feasible excluded)</span>
              {refreshing && <span className="ml-2 text-xs text-accent font-semibold animate-pulse">…updating</span>}
            </span>
          )}
        </h2>
      </div>
      <div className="flex items-center gap-3">
        {list && list.total === 0 && (
          <button onClick={onClear} className="text-sm font-semibold underline text-accent hover:brightness-110">Clear all filters</button>
        )}
        {hasRows ? (
          <a
            href={exportHref}
            // Let the server's Content-Disposition name the file
            // (`plaza-register-YYYY-MM-DD.xlsx`); omitting `download=` here
            // keeps the name in sync if the server format changes later.
            className="inline-flex items-center gap-2 border border-bord bg-card hover:bg-page text-ink font-semibold text-sm px-3 py-2 rounded"
            title="Download the current register as an Excel file. Honours the active filters and visible columns."
          >
            <Download size={14} aria-hidden />
            Export Excel
          </a>
        ) : (
          <span
            className="inline-flex items-center gap-2 border border-bord bg-card text-grey font-semibold text-sm px-3 py-2 rounded opacity-50 cursor-not-allowed"
            title="No rows to export under the current filters."
            aria-disabled="true"
          >
            <Download size={14} aria-hidden />
            Export Excel
          </span>
        )}
        <CustomizeColumnsPanel
          selected={columnPrefs.keys}
          onToggle={columnPrefs.toggle}
          onSelectAll={columnPrefs.selectAll}
          onReset={columnPrefs.resetToDefault}
          totalCatalogueCount={COLUMN_CATALOGUE.length}
        />
      </div>
    </div>
  );
}

function Orbs() {
  // Two very subtle, slow-moving blobs. The CSS backdrop already carries the
  // colour; these just add the faintest sense of depth behind glass cards.
  // Hidden on narrow screens where they'd compete with content.
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden z-0 hidden md:block">
      <div className="orb top-[-120px] left-[-60px] w-[420px] h-[420px] bg-accent/20" />
      <div className="orb bottom-[-160px] right-[-80px] w-[460px] h-[460px] bg-brand-burgundy/15" />
    </div>
  );
}

function KpiSkeleton({ title }: { title?: string }) {
  return (
    <section className="mb-6" aria-hidden>
      {title && (
        <div className="h-3 rounded w-24 mb-2 skeleton" />
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="glass rounded-xl p-4">
            <div className="h-3 rounded w-1/2 skeleton" />
            <div className="h-9 rounded w-2/3 mt-2 skeleton" />
          </div>
        ))}
      </div>
    </section>
  );
}
function CardsSkeleton() {
  return (
    <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 mb-6" aria-hidden>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="glass rounded-xl p-4">
          <div className="h-4 rounded w-1/2 skeleton" />
          <div className="h-2 rounded w-full mt-3 skeleton" />
          <div className="h-24 rounded mt-3 skeleton" />
        </div>
      ))}
    </section>
  );
}
