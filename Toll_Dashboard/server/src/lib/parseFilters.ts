import { z } from 'zod';
import { AGENCY_OPTIONS, LOCATION_FINALIZED_OPTIONS } from './labels.js';
import type { Filters, StatusFilter } from '../db/filters.js';

const statusParam = z
  .union([z.literal('none'), z.coerce.number().int().positive()])
  .optional();

const KNOWN_LIST_PARAMS = new Set(['sort', 'dir', 'page', 'pageSize']);

const locationFinalizedParam = z
  .union([z.literal('none'), z.enum(LOCATION_FINALIZED_OPTIONS)])
  .optional();

const agencyParam = z
  .union([z.literal('none'), z.enum(AGENCY_OPTIONS)])
  .optional();

// Plaza type is a raw label from the status catalogue; blanks are legal
// and surface as "Not specified" on the client. Bound length so the schema
// still rejects garbage input without second-guessing the catalogue.
const plazaTypeParam = z
  .union([z.literal('none'), z.string().min(1).max(500)])
  .optional();

const forestIssueParam = z
  .union([z.literal('none'), z.enum(['Yes', 'No'])])
  .optional();

export const filtersSchema = z
  .object({
    zone: z.coerce.number().int().positive().optional(),
    circle: z.coerce.number().int().positive().optional(),
    division: z.coerce.number().int().positive().optional(),
    civil: statusParam,
    layout: statusParam,
    si: statusParam,
    notification: statusParam,
    operator: statusParam,
    locationFinalized: locationFinalizedParam,
    entryType: z.enum(['road', 'bridge']).optional(),
    agency: agencyParam,
    plazaType: plazaTypeParam,
    forestIssue: forestIssueParam,
    targetDateDueBy: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    q: z.string().min(1).max(200).optional(),
    // Exclude plazas whose civil-work status has the given tone. Used by the
    // dashboard to hide Not Feasible plazas from the main register/charts by
    // default; the "Show Not Feasible" button fetches without this filter.
    excludeCivilTone: z
      .enum(['done', 'progress', 'pending', 'not_feasible', 'neutral'])
      .optional(),
  })
  .strict();

export function parseFilters(query: unknown): Filters {
  const q = (query ?? {}) as Record<string, unknown>;
  const forSchema: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(q)) {
    if (KNOWN_LIST_PARAMS.has(k)) continue;
    if (v === undefined || v === null || v === '') continue;
    forSchema[k] = v;
  }
  const parsed = filtersSchema.parse(forSchema);
  const f: Filters = {};
  if (parsed.zone !== undefined) f.zone = parsed.zone;
  if (parsed.circle !== undefined) f.circle = parsed.circle;
  if (parsed.division !== undefined) f.division = parsed.division;
  if (parsed.civil !== undefined) f.civil = parsed.civil as StatusFilter;
  if (parsed.layout !== undefined) f.layout = parsed.layout as StatusFilter;
  if (parsed.si !== undefined) f.si = parsed.si as StatusFilter;
  if (parsed.notification !== undefined) f.notification = parsed.notification as StatusFilter;
  if (parsed.operator !== undefined) f.operator = parsed.operator as StatusFilter;
  if (parsed.locationFinalized !== undefined) f.locationFinalized = parsed.locationFinalized;
  if (parsed.entryType !== undefined) f.entryType = parsed.entryType;
  if (parsed.agency !== undefined) f.agency = parsed.agency;
  if (parsed.plazaType !== undefined) f.plazaType = parsed.plazaType;
  if (parsed.forestIssue !== undefined) f.forestIssue = parsed.forestIssue;
  if (parsed.targetDateDueBy !== undefined) f.targetDateDueBy = parsed.targetDateDueBy;
  if (parsed.q !== undefined) f.q = parsed.q;
  if (parsed.excludeCivilTone !== undefined) f.excludeCivilTone = parsed.excludeCivilTone;
  return f;
}
