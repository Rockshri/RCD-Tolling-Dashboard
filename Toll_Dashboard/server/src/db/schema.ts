import { sql, SQL } from 'drizzle-orm';
import {
  pgTable, pgEnum, serial, bigserial, integer, text, numeric,
  boolean, timestamp, date, index, uniqueIndex, check,
} from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('user_role', ['viewer', 'editor', 'admin']);
export const forestIssueEnum = pgEnum('forest_issue', ['Yes', 'No']);

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(),
  email: text('email'),
  passwordHash: text('password_hash').notNull(),
  role: roleEnum('role').notNull().default('viewer'),
  disabled: boolean('disabled').notNull().default(false),
  mustChangePassword: boolean('must_change_password').notNull().default(true),
  failedLoginCount: integer('failed_login_count').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
});

export const passwordResets = pgTable('password_resets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
});

export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  ip: text('ip'),
  userAgent: text('user_agent'),
}, (t) => [
  index('sessions_user_idx').on(t.userId),
  index('sessions_expires_idx').on(t.expiresAt),
]);

export const statusFieldEnum = pgEnum('status_field', [
  'civil', 'layout', 'system_integrator', 'toll_notification', 'toll_operator',
]);
export const statusToneEnum = pgEnum('status_tone', [
  'done', 'progress', 'pending', 'not_feasible', 'neutral',
]);
export const fileKindEnum = pgEnum('file_kind', ['pdf', 'geo_image']);

export const zones = pgTable('zones', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
});

// CR-06: Bihar administrative hierarchy now has a Circle layer between Zone
// and Division. Zone 1→N Circle 1→N Division. `circles.zoneId` and
// `divisions.circleId` keep the relation; `divisions.zoneId` is retained as
// a denormalised cache so the existing zone-filter query stays simple.
export const circles = pgTable('circles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  zoneId: integer('zone_id').references(() => zones.id),
});

export const divisions = pgTable('divisions', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  zoneId: integer('zone_id').references(() => zones.id),
  circleId: integer('circle_id').references(() => circles.id),
});

export const divisionAliases = pgTable('division_aliases', {
  rawName: text('raw_name').primaryKey(),
  divisionId: integer('division_id').notNull().references(() => divisions.id),
});

export const statusOptions = pgTable('status_options', {
  id: serial('id').primaryKey(),
  field: statusFieldEnum('field').notNull(),
  label: text('label').notNull(),
  tone: statusToneEnum('tone').notNull(),
  sortOrder: integer('sort_order').notNull(),
}, (t) => [uniqueIndex('status_options_field_label_uq').on(t.field, t.label)]);

const km = (name: string) => numeric(name, { precision: 9, scale: 3 });

export const tollPlazas = pgTable('toll_plazas', {
  id: serial('id').primaryKey(),
  sNo: integer('s_no'),
  plazaCode: text('plaza_code'),
  plazaName: text('plaza_name'),
  roadName: text('road_name').notNull(),
  shName: text('sh_name'),
  entryKind: text('entry_kind').generatedAlwaysAs(
    (): SQL => sql`case when lower(trim(${tollPlazas.shName})) = 'bridge' then 'bridge' else 'road' end`,
  ),
  divisionId: integer('division_id').references(() => divisions.id),
  villageName: text('village_name'),
  chainageRaw: text('chainage_raw'),
  chainageM: integer('chainage_m'),
  latitude: numeric('latitude', { precision: 9, scale: 6 }),
  longitude: numeric('longitude', { precision: 9, scale: 6 }),
  coordsNeedReview: boolean('coords_need_review').notNull().default(false),

  roadLen2laneKm: km('road_len_2lane_km'),
  roadLen4laneKm: km('road_len_4lane_plus_km'),
  structLen2laneKm: km('structure_len_2lane_km'),
  structLen4laneKm: km('structure_len_4lane_plus_km'),

  roadLenTotalKm: km('road_len_total_km').generatedAlwaysAs(
    (): SQL => sql`coalesce(${tollPlazas.roadLen2laneKm},0) + coalesce(${tollPlazas.roadLen4laneKm},0)`,
  ),
  structLenTotalKm: km('structure_len_total_km').generatedAlwaysAs(
    (): SQL => sql`coalesce(${tollPlazas.structLen2laneKm},0) + coalesce(${tollPlazas.structLen4laneKm},0)`,
  ),
  totalLenKm: km('total_len_km').generatedAlwaysAs(
    (): SQL => sql`coalesce(${tollPlazas.roadLen2laneKm},0) + coalesce(${tollPlazas.roadLen4laneKm},0)
      + coalesce(${tollPlazas.structLen2laneKm},0) + coalesce(${tollPlazas.structLen4laneKm},0)`,
  ),
  equivalentLenKm: km('equivalent_len_km').generatedAlwaysAs(
    (): SQL => sql`least(
      coalesce(${tollPlazas.roadLen2laneKm},0) + coalesce(${tollPlazas.roadLen4laneKm},0)
        + 10 * (coalesce(${tollPlazas.structLen2laneKm},0) + coalesce(${tollPlazas.structLen4laneKm},0)),
      5 * (coalesce(${tollPlazas.roadLen2laneKm},0) + coalesce(${tollPlazas.roadLen4laneKm},0)
        + coalesce(${tollPlazas.structLen2laneKm},0) + coalesce(${tollPlazas.structLen4laneKm},0)))`,
  ),

  apc: numeric('apc', { precision: 10, scale: 2 }),
  plazaTypeRaw: text('plaza_type_raw'),
  plazaType: text('plaza_type'),
  locationFinalized: text('location_finalized'),

  civilStatusId: integer('civil_status_id').references(() => statusOptions.id),
  // CR (2026-12-24): four civil sub-phase free-form text fields surfaced on
  // the register right after Status of Civil Work. Length-capped by DB CHECK.
  civilEw: text('civil_ew'),
  civilGsb: text('civil_gsb'),
  civilDlc: text('civil_dlc'),
  civilPqc: text('civil_pqc'),
  // CR (2026-12-28): target date of completion. Displayed on the register
  // and filterable via a single "due by" date picker. mode:'string' keeps
  // the value as a plain 'YYYY-MM-DD' string so the HTML date input accepts
  // it directly (default mode returns Date objects → ISO datetime strings).
  targetCompletionDate: date('target_completion_date', { mode: 'string' }),
  layoutStatusId: integer('layout_status_id').references(() => statusOptions.id),
  siStatusId: integer('si_status_id').references(() => statusOptions.id),
  notificationStatusId: integer('notification_status_id').references(() => statusOptions.id),
  operatorStatusId: integer('operator_status_id').references(() => statusOptions.id),

  remark: text('remark'),

  // CR-04: Forest Issues (Yes/No enum + required details when Yes) and
  // contractor details (shown only when Status of System Integrator = RFP Floated;
  // the "only when RFP Floated" rule depends on status_options and is enforced
  // in the service layer, not as a CHECK constraint).
  forestIssue: forestIssueEnum('forest_issue'),
  forestIssueText: text('forest_issue_text'),
  contractorName: text('contractor_name'),
  contractorContact: text('contractor_contact'),

  // CR (2026-12-14): explicit owning agency. Was previously derived from the
  // sh_name string, which didn't match reality in every case. Nullable so
  // legacy rows stay valid; the API layer requires one of the two values on
  // every insert/update.
  agency: text('agency'),

  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  updatedBy: integer('updated_by'),
}, (t) => [
  index('toll_plazas_division_idx').on(t.divisionId),
  index('toll_plazas_civil_idx').on(t.civilStatusId),
  index('toll_plazas_layout_idx').on(t.layoutStatusId),
  index('toll_plazas_si_idx').on(t.siStatusId),
  index('toll_plazas_notification_idx').on(t.notificationStatusId),
  index('toll_plazas_operator_idx').on(t.operatorStatusId),
  index('toll_plazas_entry_kind_idx').on(t.entryKind),
  index('toll_plazas_location_finalized_idx').on(t.locationFinalized),
  // Yes ⇒ text present (1–500 chars); No or NULL ⇒ text must be NULL. The
  // coalesce + IS DISTINCT FROM form avoids NULL-triggered constraint passes.
  check('forest_issue_text_chk', sql`(
    (${t.forestIssue} IS NOT DISTINCT FROM 'Yes' AND coalesce(length(btrim(${t.forestIssueText})), 0) BETWEEN 1 AND 500)
    OR (${t.forestIssue} IS DISTINCT FROM 'Yes' AND ${t.forestIssueText} IS NULL)
  )`),
  check(
    'contractor_name_chk',
    sql`${t.contractorName} IS NULL OR length(btrim(${t.contractorName})) BETWEEN 2 AND 100`,
  ),
  check(
    'contractor_contact_chk',
    sql`${t.contractorContact} IS NULL OR ${t.contractorContact} ~ '^[6-9][0-9]{9}$'`,
  ),
  check(
    'toll_plazas_agency_chk',
    sql`${t.agency} IS NULL OR ${t.agency} IN ('BSRDC', 'BRPNNL')`,
  ),
  check(
    'civil_ew_chk',
    sql`${t.civilEw} IS NULL OR length(btrim(${t.civilEw})) BETWEEN 1 AND 100`,
  ),
  check(
    'civil_gsb_chk',
    sql`${t.civilGsb} IS NULL OR length(btrim(${t.civilGsb})) BETWEEN 1 AND 100`,
  ),
  check(
    'civil_dlc_chk',
    sql`${t.civilDlc} IS NULL OR length(btrim(${t.civilDlc})) BETWEEN 1 AND 100`,
  ),
  check(
    'civil_pqc_chk',
    sql`${t.civilPqc} IS NULL OR length(btrim(${t.civilPqc})) BETWEEN 1 AND 100`,
  ),
  index('toll_plazas_agency_idx').on(t.agency),
]);

export const plazaFiles = pgTable('plaza_files', {
  id: serial('id').primaryKey(),
  plazaId: integer('plaza_id').notNull().references(() => tollPlazas.id, { onDelete: 'cascade' }),
  kind: fileKindEnum('kind').notNull(),
  originalName: text('original_name').notNull(),
  storageKey: text('storage_key').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  exifLat: numeric('exif_lat', { precision: 9, scale: 6 }),
  exifLong: numeric('exif_long', { precision: 9, scale: 6 }),
  uploadedBy: integer('uploaded_by'),
  uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow(),
  // CR-UI (2026-12-10): versioning + capture date.
  //  - supersededAt IS NULL  → this file is the current/active version.
  //  - supersededAt/By set   → this row was replaced by a newer upload; the
  //    file on disk is retained so the previous photo can still be viewed.
  //  - capturedAt mirrors EXIF DateTimeOriginal (when the phone took the
  //    picture); NULL when EXIF is missing (WhatsApp forwards, screen caps).
  supersededAt: timestamp('superseded_at', { withTimezone: true }),
  supersededById: integer('superseded_by'),
  capturedAt: timestamp('captured_at', { withTimezone: true }),
  // CR (2026-12-16): optional free-text annotation shown below each photo
  // tile on the PlazaForm edit page (and read-only in the detail modal).
  // Max 500 chars — matches the server zod bound and the DB check.
  description: text('description'),
}, (t) => [
  check(
    'plaza_files_description_chk',
    sql`${t.description} IS NULL OR length(${t.description}) <= 500`,
  ),
]);

export const auditLog = pgTable('audit_log', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  plazaId: integer('plaza_id'),
  field: text('field'),
  oldValue: text('old_value'),
  newValue: text('new_value'),
  changedBy: integer('changed_by'),
  changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
});

export const importLog = pgTable('import_log', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  sourceRow: integer('source_row'),
  field: text('field'),
  rawValue: text('raw_value'),
  action: text('action'),
  note: text('note'),
});

// CR-09: System Integrator works. One lookup row per activity, one value
// row per (plaza, activity). The value table holds no blank rows — the
// PATCH /api/si/works/:id handler deletes rows instead of saving empties.
// Migration 0019_si_works.sql owns the physical schema; this is the typed
// view used by the server for queries.
export const siActivities = pgTable('si_activities', {
  key: text('key').primaryKey(),
  label: text('label').notNull(),
  sortOrder: integer('sort_order').notNull(),
  active: boolean('active').notNull().default(true),
}, (t) => [
  check('si_activities_key_chk', sql`${t.key} ~ '^[a-z][a-z0-9_]*$'`),
]);

export const plazaSiWork = pgTable('plaza_si_work', {
  plazaId: integer('plaza_id').notNull().references(() => tollPlazas.id, { onDelete: 'cascade' }),
  activityKey: text('activity_key').notNull().references(() => siActivities.key),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  // Plain integer, no FK — matches toll_plazas.updated_by.
  updatedBy: integer('updated_by'),
}, (t) => [
  // Composite primary key enforced by the migration; declare it here so
  // Drizzle types a single row per (plaza, activity).
  uniqueIndex('plaza_si_work_pkey').on(t.plazaId, t.activityKey),
  index('plaza_si_work_activity_idx').on(t.activityKey),
  check(
    'plaza_si_work_value_chk',
    sql`length(btrim(${t.value})) BETWEEN 1 AND 500`,
  ),
]);
