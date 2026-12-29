// CR-05 Update 1. The single source of truth for register columns — the
// Customize Columns panel, the sticky table header, each row, the mobile
// stacked card and future exports all read from this list.
//
// Column count: 27 entries. Follows the CR-05 §3.2 catalogue with two local
// adaptations from the user's earlier CR-level choices (still consistent with
// the user-confirmed defaults above):
//   • Name of Contractor + Contact Number stay merged into
//     'System Integrator Contractor details' (1 column, not 2).
//   • Remark is appended as the final column, ticked by default.
// The 15 CR-04 "default" columns + Remark produce a 16-column default view.
//
// Column keys MUST stay stable; they are what we persist in localStorage. If
// you need to rename a key, add migration logic in useColumnPrefs that maps
// the old key to the new one (never silently drop a user's selection).

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ImageIcon } from 'lucide-react';
import type { FiltersResponse, PlazaRow } from '../lib/api';
import { StatusPill } from './StatusPill';
import { NOT_ASSIGNED, NOT_ENTERED, SI_WITH_CONTRACTOR, STATUS_FIELD_LABELS, DASH } from '../lib/labels';

export type CivilSubphaseKey = 'civilEw' | 'civilGsb' | 'civilDlc' | 'civilPqc';

export type ColumnGroup = 'Location' | 'Road and Plaza' | 'Status';

export type ColumnKey =
  | 'plazaCode' | 'roadName' | 'chainage' | 'village' | 'latitude' | 'longitude' | 'division'
  | 'agency'
  | 'shName' | 'apc' | 'plazaType'
  | 'roadLen2lane' | 'roadLen4lane' | 'roadLenTotal'
  | 'structLen2lane' | 'structLen4lane' | 'structLenTotal'
  | 'totalLen' | 'equivalentLen'
  | 'civil' | 'civilEw' | 'civilGsb' | 'civilDlc' | 'civilPqc' | 'targetDate' | 'si'
  | 'contractor' | 'notification' | 'operator' | 'forestIssue' | 'photo' | 'remark';

export type ColumnDef = {
  key: ColumnKey;
  label: string;
  group: ColumnGroup;
  default: boolean;
  nowrap?: boolean;
  mono?: boolean;
  /** Minimum cell width (px) so the column stays readable when scrolled. */
  minWidthPx: number;
};

export const COLUMN_CATALOGUE: ColumnDef[] = [
  // Location
  { key: 'plazaCode',   label: 'Toll Plaza Code', group: 'Location',       default: true,  nowrap: true,  minWidthPx: 110 },
  // CR (2026-12-28): SH/Bridge Name promoted to Location group and placed
  // before "Name of Road" per user request.
  { key: 'shName',      label: 'SH/Bridge Name',  group: 'Location',       default: true,                   minWidthPx: 110 },
  { key: 'roadName',    label: 'Name of Road',    group: 'Location',       default: true,                   minWidthPx: 180 },
  { key: 'chainage',    label: 'Chainage',        group: 'Location',       default: true,  mono: true, nowrap: true, minWidthPx: 80 },
  { key: 'village',     label: 'Village Name',    group: 'Location',       default: true,                   minWidthPx: 120 },
  { key: 'latitude',    label: 'Latitude',        group: 'Location',       default: false, mono: true, nowrap: true, minWidthPx: 90 },
  { key: 'longitude',   label: 'Longitude',       group: 'Location',       default: false, mono: true, nowrap: true, minWidthPx: 90 },
  { key: 'division',    label: 'Division',        group: 'Location',       default: false,                 minWidthPx: 120 },
  // CR (2026-12-14): explicit agency column. Unticked by default so the
  // 16-column default register stays identical for existing users.
  { key: 'agency',      label: 'Agency',          group: 'Location',       default: false, nowrap: true,   minWidthPx: 90 },
  // Road and Plaza
  { key: 'apc',          label: 'APC',                                      group: 'Road and Plaza', default: true,  mono: true, nowrap: true, minWidthPx: 70 },
  { key: 'plazaType',    label: 'Type of Plaza',                            group: 'Road and Plaza', default: true,                   minWidthPx: 130 },
  { key: 'roadLen2lane', label: 'Length of Road 2 Lane (without Str)',      group: 'Road and Plaza', default: false, mono: true, nowrap: true, minWidthPx: 110 },
  { key: 'roadLen4lane', label: 'Length of Road >=4 Lane (without Str)',    group: 'Road and Plaza', default: false, mono: true, nowrap: true, minWidthPx: 110 },
  { key: 'roadLenTotal', label: 'Total Road Length (Km)',                   group: 'Road and Plaza', default: false, mono: true, nowrap: true, minWidthPx: 100 },
  { key: 'structLen2lane', label: 'Structure >60 m (2 lane)',               group: 'Road and Plaza', default: false, mono: true, nowrap: true, minWidthPx: 100 },
  { key: 'structLen4lane', label: 'Structure >60 m (>=4 lane)',             group: 'Road and Plaza', default: false, mono: true, nowrap: true, minWidthPx: 100 },
  { key: 'structLenTotal', label: 'Total Structure Length',                 group: 'Road and Plaza', default: false, mono: true, nowrap: true, minWidthPx: 110 },
  { key: 'totalLen',       label: 'Total Length',                           group: 'Road and Plaza', default: false, mono: true, nowrap: true, minWidthPx: 100 },
  { key: 'equivalentLen',  label: 'Equivalent Length',                      group: 'Road and Plaza', default: false, mono: true, nowrap: true, minWidthPx: 100 },
  // Status
  { key: 'civil',             label: STATUS_FIELD_LABELS.civil,                 group: 'Status', default: true,                  minWidthPx: 130 },
  // CR (2026-12-24): civil work sub-phases, inline-editable. Default ON so
  // they're visible right after Status of Civil Work in the register.
  { key: 'civilEw',           label: 'E/W',                                     group: 'Status', default: true,                  minWidthPx: 140 },
  { key: 'civilGsb',          label: 'GSB',                                     group: 'Status', default: true,                  minWidthPx: 140 },
  { key: 'civilDlc',          label: 'DLC',                                     group: 'Status', default: true,                  minWidthPx: 140 },
  { key: 'civilPqc',          label: 'PQC',                                     group: 'Status', default: true,                  minWidthPx: 140 },
  { key: 'si',                label: STATUS_FIELD_LABELS.system_integrator,     group: 'Status', default: true,                  minWidthPx: 130 },
  { key: 'contractor',        label: 'System Integrator Contractor details',    group: 'Status', default: true,                  minWidthPx: 170 },
  // CR-05 Update 1 Q2: Status of Toll Notification unticked by default.
  { key: 'notification',      label: STATUS_FIELD_LABELS.toll_notification,     group: 'Status', default: false,                 minWidthPx: 130 },
  { key: 'operator',          label: STATUS_FIELD_LABELS.toll_operator,         group: 'Status', default: true,                  minWidthPx: 130 },
  { key: 'forestIssue',       label: 'Forest Issues',                           group: 'Status', default: true,                  minWidthPx: 140 },
  // CR-UI (2026-12-05): "Photo" column — View-photo link opens the geo-image
  // viewer modal. Count badge when the plaza has more than one geo_image.
  { key: 'photo',             label: 'Photo',                                   group: 'Status', default: true,                  minWidthPx: 110 },
  { key: 'remark',            label: 'Remark',                                  group: 'Status', default: true,                  minWidthPx: 160 },
  // CR (2026-12-28): target date of completion — placed after Remark.
  { key: 'targetDate',        label: 'Target Date of Completion',               group: 'Status', default: true,  nowrap: true,   minWidthPx: 150 },
];

export const CATALOGUE_KEYS = new Set<ColumnKey>(COLUMN_CATALOGUE.map((c) => c.key));
export const DEFAULT_KEYS: ColumnKey[] = COLUMN_CATALOGUE.filter((c) => c.default).map((c) => c.key);

function findStatus(field: keyof FiltersResponse['statusOptions'], id: number | null, filters: FiltersResponse) {
  if (id == null) return { label: null, tone: 'neutral' as const };
  const opt = filters.statusOptions[field].find((o) => o.id === id);
  return opt
    ? { label: opt.label, tone: opt.tone as string }
    : { label: null, tone: 'neutral' as const };
}

const Grey = ({ children }: { children: ReactNode }) => (
  <span className="text-grey">{children}</span>
);

/**
 * Callbacks the row cell may fire. Kept separate from `renderCell`'s plaza
 * data so most columns don't need them.
 */
export type CellCallbacks = {
  /** Open the dedicated geo-image viewer modal for this plaza id. */
  onOpenPhoto?: (plazaId: number) => void;
  /**
   * Save a civil sub-phase cell edit. Receives the new string (or null to
   * clear). Only provided when the current user is editor/admin; when
   * undefined the cells render read-only.
   */
  onSubphaseSave?: (plazaId: number, field: CivilSubphaseKey, value: string | null) => void;
};

/**
 * Tiny inline text editor used by the four civil sub-phase columns. Click a
 * cell to focus; blur or Enter commits; Esc restores the original value.
 * Click-away on the row is prevented via stopPropagation so editing doesn't
 * open the detail modal.
 */
function SubphaseCell({
  plazaId, field, value, onSave,
}: {
  plazaId: number; field: CivilSubphaseKey; value: string | null;
  onSave: (plazaId: number, field: CivilSubphaseKey, value: string | null) => void;
}) {
  const [draft, setDraft] = useState<string>(value ?? '');
  const original = value ?? '';
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  // Keep draft in sync when the server value changes (e.g. RTK Query refetch
  // after another user edits the same row). Safe to run on every value change
  // because commits happen on blur, well before the invalidation lands.
  useEffect(() => { setDraft(value ?? ''); }, [value]);

  // Auto-resize to content so the full string is always visible (wraps instead
  // of truncating). Runs on every draft change and once on mount.
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${ta.scrollHeight}px`;
  }, [draft]);

  function commit() {
    const trimmed = draft.trim();
    const next = trimmed === '' ? null : trimmed;
    if ((value ?? null) === next) return;
    onSave(plazaId, field, next);
  }

  return (
    <textarea
      ref={taRef}
      rows={1}
      value={draft}
      maxLength={100}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        // Enter commits (short labels — newlines don't make sense here).
        if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); }
        else if (e.key === 'Escape') { setDraft(original); (e.target as HTMLTextAreaElement).blur(); }
      }}
      placeholder="—"
      className="w-full min-w-0 resize-none overflow-hidden bg-transparent border border-transparent hover:border-bord focus:border-accent focus:bg-card rounded px-1.5 py-1 text-sm font-bold text-ink outline-none break-words whitespace-pre-wrap leading-snug"
    />
  );
}

/** Render a single cell for a given plaza row and column key. */
export function renderCell(
  key: ColumnKey,
  r: PlazaRow,
  filters: FiltersResponse,
  callbacks?: CellCallbacks,
): ReactNode {
  switch (key) {
    case 'plazaCode':
      return r.plazaCode || <span className="font-semibold text-ink">{NOT_ASSIGNED}</span>;
    case 'roadName':
      return r.roadName;
    case 'chainage':
      return r.chainageRaw ?? <Grey>Not available</Grey>;
    case 'village':
      return r.villageName?.trim() ? r.villageName : <Grey>Not available</Grey>;
    case 'latitude':
      return r.latitude ?? <Grey>Not available</Grey>;
    case 'longitude':
      return r.longitude ?? <Grey>Not available</Grey>;
    case 'division':
      return r.divisionName ?? <Grey>Not available</Grey>;
    case 'agency':
      return r.agency ?? <Grey>Not set</Grey>;
    case 'shName':
      return r.shName ?? <Grey>Not available</Grey>;
    case 'apc':
      return r.apc ?? <Grey>Not available</Grey>;
    case 'plazaType':
      return r.plazaTypeRaw ?? <Grey>Not available</Grey>;
    case 'roadLen2lane':  return r.roadLen2laneKm ?? <Grey>Not available</Grey>;
    case 'roadLen4lane':  return r.roadLen4laneKm ?? <Grey>Not available</Grey>;
    case 'roadLenTotal':  return r.roadLenTotalKm ?? <Grey>Not available</Grey>;
    case 'structLen2lane': return r.structLen2laneKm ?? <Grey>Not available</Grey>;
    case 'structLen4lane': return r.structLen4laneKm ?? <Grey>Not available</Grey>;
    case 'structLenTotal': return r.structLenTotalKm ?? <Grey>Not available</Grey>;
    case 'totalLen':       return r.totalLenKm ?? <Grey>Not available</Grey>;
    case 'equivalentLen':  return r.equivalentLenKm ?? <Grey>Not available</Grey>;
    case 'civil': {
      const s = findStatus('civil', r.civilId, filters);
      return <StatusPill label={s.label} tone={s.tone} />;
    }
    case 'civilEw':
    case 'civilGsb':
    case 'civilDlc':
    case 'civilPqc': {
      const v = r[key];
      if (!callbacks?.onSubphaseSave) {
        // Read-only (viewer role or callback not wired).
        return v?.trim()
          ? <span className="text-sm font-bold text-ink break-words whitespace-normal">{v}</span>
          : <Grey>{DASH}</Grey>;
      }
      return <SubphaseCell plazaId={r.id} field={key} value={v} onSave={callbacks.onSubphaseSave} />;
    }
    case 'targetDate': {
      if (!r.targetCompletionDate) return <Grey>{DASH}</Grey>;
      // Accept either 'YYYY-MM-DD' (preferred) or an ISO datetime from older
      // caches; slice to the first 10 chars to normalise.
      const iso = r.targetCompletionDate.slice(0, 10);
      const parts = iso.split('-');
      if (parts.length !== 3) return iso;
      const [y, m, d] = parts;
      const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      const mi = Number(m) - 1;
      const monthLabel = mi >= 0 && mi < 12 ? months[mi] : m;
      return <span className="font-semibold text-ink">{`${d}-${monthLabel}-${y}`}</span>;
    }
    case 'si': {
      const s = findStatus('system_integrator', r.siId, filters);
      return <StatusPill label={s.label} tone={s.tone} />;
    }
    case 'contractor': {
      if (!r.contractorName && !r.contractorContact) return <Grey>{DASH}</Grey>;
      return (
        <div className="space-y-0.5 text-[12px] leading-tight">
          <div className="text-ink break-words">
            {r.contractorName ?? <Grey>{NOT_ENTERED}</Grey>}
          </div>
          <div className="num text-grey whitespace-nowrap">
            {r.contractorContact ?? NOT_ENTERED}
          </div>
        </div>
      );
    }
    case 'notification': {
      const s = findStatus('toll_notification', r.notificationId, filters);
      return <StatusPill label={s.label} tone={s.tone} />;
    }
    case 'operator': {
      const s = findStatus('toll_operator', r.operatorId, filters);
      return <StatusPill label={s.label} tone={s.tone} />;
    }
    case 'forestIssue': {
      const label = r.forestIssue ?? 'Not updated';
      const tone = r.forestIssue === 'Yes' ? 'bg-bad' : r.forestIssue === 'No' ? 'bg-good' : 'bg-grey';
      return (
        <div className="space-y-1">
          <span className={`inline-block ${tone} text-white font-semibold text-[10px] leading-tight uppercase tracking-wide px-2 py-0.5 rounded`}>
            {label}
          </span>
          {r.forestIssue === 'Yes' && r.forestIssueText && (
            <div className="text-[11px] text-ink break-words whitespace-pre-wrap">
              {r.forestIssueText}
            </div>
          )}
        </div>
      );
    }
    case 'photo': {
      const n = r.geoImageCount ?? 0;
      if (n === 0) return <Grey>{DASH}</Grey>;
      const label = n === 1 ? 'View photo' : `View photos (${n})`;
      return (
        <button
          type="button"
          onClick={(e) => {
            // The whole row is clickable (opens the detail modal). Stop the
            // propagation so clicking this button only opens the photo viewer.
            e.stopPropagation();
            callbacks?.onOpenPhoto?.(r.id);
          }}
          className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-accent hover:underline underline-offset-2"
        >
          <ImageIcon size={14} aria-hidden />
          {label}
        </button>
      );
    }
    case 'remark':
      return r.remark ?? <Grey>{DASH}</Grey>;
  }
}
