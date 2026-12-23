-- CR (2026-12-16): per-file description. PlazaForm renders a text input
-- below every photo tile; the detail modal shows the saved value read-only.
-- Nullable so existing rows stay valid without a backfill. Length capped
-- at 500 chars in both the API (zod) and the DB (CHECK) so the two agree.
-- Idempotent — safe to re-run on a database that already has this column.

ALTER TABLE "plaza_files"
  ADD COLUMN IF NOT EXISTS "description" text;--> statement-breakpoint

ALTER TABLE "plaza_files"
  DROP CONSTRAINT IF EXISTS "plaza_files_description_chk";--> statement-breakpoint

ALTER TABLE "plaza_files"
  ADD CONSTRAINT "plaza_files_description_chk"
  CHECK ("description" IS NULL OR length("description") <= 500);
