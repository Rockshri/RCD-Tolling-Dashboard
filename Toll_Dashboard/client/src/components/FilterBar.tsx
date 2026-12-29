import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Search, X } from 'lucide-react';
import type { FiltersResponse } from '../lib/api';
import { useFilters, type FilterKey } from '../lib/useFilters';
import { STATUS_FIELD_LABELS } from '../lib/labels';
import { CustomizeFiltersPanel } from './CustomizeFiltersPanel';
import { useFilterPrefs } from '../lib/useFilterPrefs';
import type { FilterCatalogueKey } from './filterCatalogue';
import { useAuth } from '../lib/auth';

// CR-UI follow-up (2026-12-05): collapsible filter box. The toggle state
// persists per-user in localStorage so a user who prefers the compact view
// keeps it across reloads. Shape: {"v":1,"collapsed":true|false}.
const COLLAPSE_PREFIX = 'rcd.filterBarCollapsed.v1';

function readCollapsed(userId: number | undefined): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(`${COLLAPSE_PREFIX}.${userId ?? 'anon'}`);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed?.collapsed);
  } catch {
    return false;
  }
}

type Props = { filters: FiltersResponse };

const STATUS_FILTERS: Array<{ key: FilterKey; label: string; field: keyof FiltersResponse['statusOptions'] }> = [
  { key: 'civil', label: STATUS_FIELD_LABELS.civil, field: 'civil' },
  { key: 'si', label: STATUS_FIELD_LABELS.system_integrator, field: 'system_integrator' },
  { key: 'notification', label: STATUS_FIELD_LABELS.toll_notification, field: 'toll_notification' },
  { key: 'operator', label: STATUS_FIELD_LABELS.toll_operator, field: 'toll_operator' },
];

export function FilterBar({ filters }: Props) {
  const { state, set, clearAll } = useFilters();
  const filterPrefs = useFilterPrefs();
  const visible = (k: FilterCatalogueKey) => filterPrefs.keys.includes(k);
  const { me } = useAuth();
  const [collapsed, setCollapsed] = useState<boolean>(() => readCollapsed(me?.id));
  const [search, setSearch] = useState(state.q ?? '');

  // Re-read when the signed-in user changes (post-login) and persist on every flip.
  useEffect(() => { setCollapsed(readCollapsed(me?.id)); }, [me?.id]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        `${COLLAPSE_PREFIX}.${me?.id ?? 'anon'}`,
        JSON.stringify({ v: 1, collapsed }),
      );
    } catch { /* storage full / disabled */ }
  }, [collapsed, me?.id]);

  // Count active filters so the compact header can show a badge.
  const activeCount = Object.values(state).filter((v) => v).length;

  useEffect(() => { setSearch(state.q ?? ''); }, [state.q]);
  useEffect(() => {
    const t = setTimeout(() => {
      if ((state.q ?? '') !== search) set('q', search || undefined);
    }, 300);
    return () => clearTimeout(t);

  }, [search]);

  const anyActive = Object.values(state).some((v) => v);
  const zoneDisabled = filters.divisions.every((d) => d.zoneId == null);
  const circleDisabled = (filters.circles ?? []).length === 0;

  // Cascading Zone → Circle → Division. Narrower choice resets the broader one
  // only when the broader doesn't match: if a user picks a Division that
  // belongs to a different Circle, the Circle filter clears so the UI stays
  // consistent. We do the opposite path (changing Zone clears Circle and
  // Division if they no longer belong) in the onChange handlers below.
  const circlesForZone = (filters.circles ?? []).filter(
    (c) => !state.zone || String(c.zoneId) === state.zone,
  );
  const divisionsForScope = filters.divisions.filter((d) => {
    if (state.zone && String(d.zoneId) !== state.zone) return false;
    if (state.circle && String(d.circleId) !== state.circle) return false;
    return true;
  });

  return (
    <section className="glass rounded-xl p-4 mb-6 relative z-30" aria-label="Filters">
      <div className={`flex items-center justify-between gap-3 flex-wrap ${collapsed ? '' : 'mb-3'}`}>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          aria-controls="filter-bar-body"
          className="inline-flex items-center gap-2 font-heading font-semibold text-sm uppercase tracking-wide text-grey hover:text-ink transition group"
        >
          <motion.span
            aria-hidden
            animate={{ rotate: collapsed ? -90 : 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="inline-flex"
          >
            <ChevronDown size={16} />
          </motion.span>
          Filters
          {activeCount > 0 && (
            <span className="num ml-1 inline-flex items-center justify-center min-w-5 h-5 text-[10px] font-bold rounded-full bg-accent/10 text-accent px-1.5">
              {activeCount} active
            </span>
          )}
        </button>
        <CustomizeFiltersPanel
          selected={filterPrefs.keys}
          onToggle={filterPrefs.toggle}
          onSelectAll={filterPrefs.selectAll}
          onReset={filterPrefs.resetToDefault}
        />
      </div>
      <AnimatePresence initial={false}>
      {!collapsed && (
      <motion.div
        key="filter-body"
        id="filter-bar-body"
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="overflow-hidden"
      >
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {visible('zone') && (
          <Select
            label={zoneDisabled ? 'Zone (mapping not supplied)' : 'Zone'}
            value={state.zone}
            disabled={zoneDisabled}
            onChange={(v) => {
              set('zone', v);
              if (state.circle) {
                const c = filters.circles?.find((x) => String(x.id) === state.circle);
                if (c && v && String(c.zoneId) !== v) set('circle', undefined);
              }
              if (state.division) {
                const d = filters.divisions.find((x) => String(x.id) === state.division);
                if (d && v && String(d.zoneId) !== v) set('division', undefined);
              }
            }}
            options={filters.zones.map((z) => ({ value: String(z.id), label: z.name }))}
          />
        )}
        {visible('circle') && (
          <Select
            label={circleDisabled ? 'Circle (mapping not supplied)' : 'Circle'}
            value={state.circle}
            disabled={circleDisabled}
            onChange={(v) => {
              set('circle', v);
              if (state.division) {
                const d = filters.divisions.find((x) => String(x.id) === state.division);
                if (d && v && String(d.circleId) !== v) set('division', undefined);
              }
            }}
            options={circlesForZone.map((c) => ({ value: String(c.id), label: c.name }))}
          />
        )}
        {visible('division') && (
          <Select
            label="Division"
            value={state.division}
            onChange={(v) => set('division', v)}
            options={divisionsForScope.map((d) => ({ value: String(d.id), label: d.name }))}
          />
        )}
        {STATUS_FILTERS.filter((f) => visible(f.key as FilterCatalogueKey)).map(({ key, label, field }) => (
          <Select
            key={key}
            label={label}
            value={state[key]}
            onChange={(v) => set(key, v)}
            // "Not updated" is intentionally NOT in the dropdown (user request, 2026-11-04).
            options={filters.statusOptions[field].map((o) => ({ value: String(o.id), label: o.label }))}
          />
        ))}
        {visible('targetDateDueBy') && (
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-grey">Target Date (due by)</span>
            <input
              type="date"
              value={state.targetDateDueBy ?? ''}
              onChange={(e) => set('targetDateDueBy', e.target.value || undefined)}
              className="border border-bord bg-card rounded-md px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </label>
        )}
        {visible('entryType') && (
          <Select
            label="SH / Bridge"
            value={state.entryType}
            onChange={(v) => set('entryType', v)}
            options={[
              { value: 'road', label: 'SH-#' },
              { value: 'bridge', label: 'Bridge' },
            ]}
          />
        )}
        {visible('agency') && (
          <Select
            label="Agency"
            value={state.agency}
            onChange={(v) => set('agency', v)}
            // CR (2026-12-14): BSRDC / BRPNNL from AGENCY_OPTIONS on the
            // server. The "none" sentinel surfaces legacy rows that haven't
            // had an agency set yet so they can be found and filled in.
            options={[
              ...filters.agencyOptions.map((a) => ({ value: a, label: a })),
              { value: 'none', label: 'Not set' },
            ]}
          />
        )}
        {visible('plazaType') && (
          <Select
            label="Type of Plaza"
            value={state.plazaType}
            onChange={(v) => set('plazaType', v)}
            // Options come from the /filters endpoint. Plazas with no type
            // land in a "Not specified" bucket already produced by the
            // server, so the filter list mirrors what the user sees in the
            // detail view.
            options={filters.plazaTypes.map((t) => ({
              value: t.type === 'Not specified' ? 'none' : t.type,
              label: t.type,
            }))}
          />
        )}
        {visible('forestIssue') && (
          <Select
            label="Forest Issues"
            value={state.forestIssue}
            onChange={(v) => set('forestIssue', v)}
            options={[
              { value: 'Yes', label: 'Yes' },
              { value: 'No',  label: 'No' },
              { value: 'none', label: 'Not recorded' },
            ]}
          />
        )}
        <div className="col-span-1 md:col-span-2 lg:col-span-4 flex gap-3 items-end">
          <div className="flex-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-grey mb-1">
              Search (road, plaza, SH)
            </label>
            <div className="relative">
              <Search
                size={16}
                aria-hidden
                className="absolute left-3 top-1/2 -translate-y-1/2 text-grey pointer-events-none"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Type to search…"
                className="w-full pl-9 pr-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            onClick={clearAll}
            disabled={!anyActive}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md glass-soft text-ink hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-sm transition"
          >
            <X size={14} aria-hidden /> Clear all
          </button>
        </div>
      </div>
      </motion.div>
      )}
      </AnimatePresence>
    </section>
  );
}

function Select({
  label, value, onChange, options, disabled,
}: {
  label: string;
  value: string | undefined;
  onChange: (v: string | undefined) => void;
  options: Array<{ value: string; label: string }>;
  disabled?: boolean;
}) {
  return (
    <div>
      <label className="block text-xs font-bold uppercase tracking-wider text-grey mb-1.5">{label}</label>
      <select
        value={value ?? ''}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value || undefined)}
        className="w-full px-3 py-2 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
      >
        <option value="">All</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}
