// Shared labels — mirror of server/src/lib/labels.ts. Keep both files in sync.
// Internal keys, URL query names and DB enum values stay unchanged.

export const STATUS_FIELD_LABELS = {
  civil: 'Status of Civil Work',
  layout: 'Status of Layout',
  system_integrator: 'Status of System Integrator',
  toll_notification: 'Status of Toll Notification',
  toll_operator: 'Name of Toll Operator',
} as const;

export type StatusFieldKey = keyof typeof STATUS_FIELD_LABELS;

export const NOT_FEASIBLE = 'Not Feasible';
export const NOT_UPDATED = 'Not updated';
export const NOT_ASSIGNED = 'Not assigned';
export const IN_PROCESS = 'In Process';
export const DONE = 'Done';
export const WORK_STARTED = 'Work started';
export const YET_TO_BE_STARTED = 'Yet to be Started';
export const YET_TO_BE_PROCESSED = 'Yet to be Processed';
export const RFP_FLOATED = 'RFP Floated';
export const RFP_ALLOTED = 'RFP Alloted';
export const SI_WITH_CONTRACTOR: readonly string[] = [RFP_FLOATED, RFP_ALLOTED];

export const LOCATION_FINALIZED_OPTIONS = ['Yes', 'Yet to be Finalized', 'Not-Feasible', 'No'] as const;
export type LocationFinalized = (typeof LOCATION_FINALIZED_OPTIONS)[number];

// CR (2026-12-14): owning-agency options — mirror of server/src/lib/labels.ts.
export const AGENCY_OPTIONS = ['BSRDC', 'BRPNNL'] as const;
export type Agency = (typeof AGENCY_OPTIONS)[number];

// CR-04 shared constants — mirror of server/src/lib/labels.ts.
export const FOREST_ISSUE_OPTIONS = ['Yes', 'No'] as const;
export type ForestIssue = (typeof FOREST_ISSUE_OPTIONS)[number];
export const FOREST_ISSUE_TEXT_MAX = 500;
export const CONTRACTOR_NAME_MIN = 2;
export const CONTRACTOR_NAME_MAX = 100;
export const NOT_ENTERED = 'Not entered';
export const DASH = '—';

/** Same algorithm as the server-side normaliser — kept in sync for form hints. */
export function normaliseIndianMobile(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[\s\-+()]/g, '');
  const withoutPrefix = digits.replace(/^(?:91|0)(?=[6-9]\d{9}$)/, '');
  return /^[6-9]\d{9}$/.test(withoutPrefix) ? withoutPrefix : null;
}
