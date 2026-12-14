-- CR (2026-12-14): explicit agency field for each plaza. Values: BSRDC or
-- BRPNNL. Replaces the old implicit derivation (SH-% ⇒ BSRDC, Bridge ⇒
-- BRPNNL) which didn't hold in practice — some SH-named roads are managed
-- by BRPNNL and some bridges by BSRDC. The summary KPIs (bsrdc, brpnnl)
-- now read this column directly.
--
-- Existing rows get NULL. The form requires a value on save, so legacy
-- rows must be updated before their next edit; the Agency filter and
-- column remain usable (NULL rows just don't match either value).
-- Idempotent — safe to re-run on a database that already has this column.

ALTER TABLE "toll_plazas"
  ADD COLUMN IF NOT EXISTS "agency" text;--> statement-breakpoint

ALTER TABLE "toll_plazas"
  DROP CONSTRAINT IF EXISTS "toll_plazas_agency_chk";--> statement-breakpoint

ALTER TABLE "toll_plazas"
  ADD CONSTRAINT "toll_plazas_agency_chk"
  CHECK ("agency" IS NULL OR "agency" IN ('BSRDC', 'BRPNNL'));--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "toll_plazas_agency_idx" ON "toll_plazas" ("agency");
