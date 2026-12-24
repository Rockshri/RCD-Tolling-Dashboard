-- CR (2026-12-24): four civil-work sub-phase columns surfaced on the register
-- next to "Status of Civil Work". Free-form short text (up to 100 chars) so
-- users can enter either a stage-status word ("Done", "In Process") or a
-- numeric progress like "80%".
--
-- All nullable with length-only CHECK constraints — matches the pattern used
-- by contractor_name / contractor_contact in migration 0010. Idempotent: safe
-- to re-run on an environment that has already been upgraded.

ALTER TABLE "toll_plazas"
  ADD COLUMN IF NOT EXISTS "civil_ew"  text;--> statement-breakpoint
ALTER TABLE "toll_plazas"
  ADD COLUMN IF NOT EXISTS "civil_gsb" text;--> statement-breakpoint
ALTER TABLE "toll_plazas"
  ADD COLUMN IF NOT EXISTS "civil_dlc" text;--> statement-breakpoint
ALTER TABLE "toll_plazas"
  ADD COLUMN IF NOT EXISTS "civil_pqc" text;--> statement-breakpoint

ALTER TABLE "toll_plazas"
  DROP CONSTRAINT IF EXISTS "civil_ew_chk";--> statement-breakpoint
ALTER TABLE "toll_plazas"
  ADD CONSTRAINT "civil_ew_chk"
  CHECK ("civil_ew" IS NULL OR length(btrim("civil_ew")) BETWEEN 1 AND 100);--> statement-breakpoint

ALTER TABLE "toll_plazas"
  DROP CONSTRAINT IF EXISTS "civil_gsb_chk";--> statement-breakpoint
ALTER TABLE "toll_plazas"
  ADD CONSTRAINT "civil_gsb_chk"
  CHECK ("civil_gsb" IS NULL OR length(btrim("civil_gsb")) BETWEEN 1 AND 100);--> statement-breakpoint

ALTER TABLE "toll_plazas"
  DROP CONSTRAINT IF EXISTS "civil_dlc_chk";--> statement-breakpoint
ALTER TABLE "toll_plazas"
  ADD CONSTRAINT "civil_dlc_chk"
  CHECK ("civil_dlc" IS NULL OR length(btrim("civil_dlc")) BETWEEN 1 AND 100);--> statement-breakpoint

ALTER TABLE "toll_plazas"
  DROP CONSTRAINT IF EXISTS "civil_pqc_chk";--> statement-breakpoint
ALTER TABLE "toll_plazas"
  ADD CONSTRAINT "civil_pqc_chk"
  CHECK ("civil_pqc" IS NULL OR length(btrim("civil_pqc")) BETWEEN 1 AND 100);
