-- CR-09: System Integrator (SI) works dashboard.
-- Additive, idempotent (safe to re-run), same style as 0017 / 0018.
--
-- Normalised:
--   si_activities  — one row per activity (lookup).
--   plaza_si_work  — one row per (plaza, activity) that has text.
--
-- An empty cell = no row. Clearing a cell DELETEs the row so `value` is
-- never blank; the CHECK below guarantees it.
--
-- Note on numbering: CR-09 was written against commit ed9cc95 when the
-- latest migration was 0017. By the time this CR is being implemented
-- 0018_target_completion_date is already in place, so this migration is
-- numbered 0019. Content unchanged from the CR §5 SQL.

CREATE TABLE IF NOT EXISTS "si_activities" (
  "key"        text PRIMARY KEY,
  "label"      text NOT NULL,
  "sort_order" integer NOT NULL,
  "active"     boolean NOT NULL DEFAULT true,
  CONSTRAINT "si_activities_key_chk" CHECK ("key" ~ '^[a-z][a-z0-9_]*$')
);--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "plaza_si_work" (
  "plaza_id"     integer NOT NULL REFERENCES "toll_plazas"("id") ON DELETE CASCADE,
  "activity_key" text    NOT NULL REFERENCES "si_activities"("key"),
  "value"        text    NOT NULL,
  "updated_at"   timestamp with time zone NOT NULL DEFAULT now(),
  "updated_by"   integer,
  PRIMARY KEY ("plaza_id", "activity_key"),
  CONSTRAINT "plaza_si_work_value_chk" CHECK (length(btrim("value")) BETWEEN 1 AND 500)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "plaza_si_work_activity_idx" ON "plaza_si_work" ("activity_key");--> statement-breakpoint

-- Seed the 16 activities verbatim from the CR, including the "(Yes/No)"
-- hints on items 1 and 4. Labels are the user's wording — do not rewrap,
-- re-case, or expand abbreviations.
INSERT INTO "si_activities" ("key", "label", "sort_order") VALUES
  ('layout_done',               'Layout Done (Yes/No)',                 10),
  ('work_program',              'Work Program',                         20),
  ('design_drawing_submitted',  'Design/Drawing Submitted',             30),
  ('team_mobilized',            'Team Mobilized (Yes/No)',              40),
  ('conduiting_piping',         'Conduiting/Piping',                    50),
  ('ms_wim',                    'MS WIM',                               60),
  ('swb',                       'SWB',                                  70),
  ('calibration_certification', 'Calibration and certification status', 80),
  ('internet_connection',       'Internet Connection',                  90),
  ('tms_lane_equipment',        'TMS Lane equipment',                  100),
  ('admin_cabin_system',        'Admin cabin system installation',     110),
  ('fire_fighting_equipment',   'Fire fighting equipment installation',120),
  ('server_ups_installation',   'Server/UPS installation',             130),
  ('fastag_etc_integration',    'FasTag and ETC integration',          140),
  ('bank_integration',          'Bank Integration',                    150),
  ('site_acceptance_test',      'Site acceptance test',                160)
ON CONFLICT ("key") DO NOTHING;
