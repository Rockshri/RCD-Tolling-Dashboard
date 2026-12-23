// CR-UI follow-up (2026-12-04). Single source of truth for the register's
// filter dropdowns. The Customize Filters panel reads from this list; FilterBar
// renders only the dropdowns whose keys the user has ticked.
//
// Search (free text), Clear-all and the Customize Filters button itself are
// NOT in this catalogue — they stay on the FilterBar at all times.

export type FilterGroup = 'Area' | 'Status' | 'Other';

// Keys match the FilterKey values in useFilters.ts so URL state stays identical.
export type FilterCatalogueKey =
  | 'zone' | 'circle' | 'division'
  | 'civil' | 'layout' | 'si' | 'notification' | 'operator'
  | 'locationFinalized' | 'entryType' | 'agency'
  | 'plazaType' | 'forestIssue';

export type FilterDef = {
  key: FilterCatalogueKey;
  label: string;
  group: FilterGroup;
  default: boolean;
};

// Column order here IS the display order in FilterBar (matches catalogue order).
export const FILTER_CATALOGUE: FilterDef[] = [
  // Area
  { key: 'zone',              label: 'Zone',             group: 'Area',   default: true },
  { key: 'circle',            label: 'Circle',           group: 'Area',   default: true },
  { key: 'division',          label: 'Division',         group: 'Area',   default: true },
  // Status
  { key: 'civil',             label: 'Status of Civil Work',          group: 'Status', default: true },
  { key: 'layout',            label: 'Status of Layout',              group: 'Status', default: true },
  { key: 'si',                label: 'Status of System Integrator',   group: 'Status', default: true },
  { key: 'notification',      label: 'Status of Toll Notification',   group: 'Status', default: true },
  { key: 'operator',          label: 'Name of Toll Operator',         group: 'Status', default: true },
  // Other
  { key: 'locationFinalized', label: 'Location Finalized', group: 'Other', default: true },
  { key: 'entryType',         label: 'SH / Bridge',        group: 'Other', default: true },
  // CR (2026-12-14): Agency filter (BSRDC / BRPNNL) ticked by default so
  // users land on the new control without having to go through Customize.
  { key: 'agency',            label: 'Agency',             group: 'Other', default: true },
  // CR (2026-12-16): Type of Plaza + Forest Issues filters. Ticked by
  // default so they appear in the FilterBar without the user having to
  // opt in. Existing tick-preferences in localStorage automatically pick
  // up these two because the useFilterPrefs hook falls back to defaults
  // for unknown keys.
  { key: 'plazaType',         label: 'Type of Plaza',      group: 'Other', default: true },
  { key: 'forestIssue',       label: 'Forest Issues',      group: 'Other', default: true },
];

export const FILTER_CATALOGUE_KEYS = new Set<FilterCatalogueKey>(
  FILTER_CATALOGUE.map((c) => c.key),
);

export const DEFAULT_FILTER_KEYS: FilterCatalogueKey[] = FILTER_CATALOGUE
  .filter((f) => f.default)
  .map((f) => f.key);
