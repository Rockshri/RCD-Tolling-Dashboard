// CR-UI follow-up (2026-12-05). Single source of truth for which status
// summary cards appear in the Status section of the dashboard. Mirrors the
// pattern of columnCatalogue + filterCatalogue so the Customize panel
// behaves identically across all three surfaces.
//
// Keys match `card.field` returned by GET /summary — these are the server-
// side status_options.field enum values and must not drift.

import { STATUS_FIELD_LABELS } from '../lib/labels';

export type StatusCardKey =
  | 'civil' | 'layout' | 'system_integrator'
  | 'toll_notification' | 'toll_operator';

export type StatusCardDef = {
  key: StatusCardKey;
  label: string;
  default: boolean;
};

export const STATUS_CARD_CATALOGUE: StatusCardDef[] = [
  { key: 'civil',             label: STATUS_FIELD_LABELS.civil,             default: true },
  { key: 'layout',            label: STATUS_FIELD_LABELS.layout,            default: true },
  { key: 'system_integrator', label: STATUS_FIELD_LABELS.system_integrator, default: true },
  { key: 'toll_notification', label: STATUS_FIELD_LABELS.toll_notification, default: true },
  { key: 'toll_operator',     label: STATUS_FIELD_LABELS.toll_operator,     default: true },
];

export const STATUS_CARD_CATALOGUE_KEYS = new Set<StatusCardKey>(
  STATUS_CARD_CATALOGUE.map((c) => c.key),
);

export const DEFAULT_STATUS_CARD_KEYS: StatusCardKey[] = STATUS_CARD_CATALOGUE
  .filter((c) => c.default)
  .map((c) => c.key);
