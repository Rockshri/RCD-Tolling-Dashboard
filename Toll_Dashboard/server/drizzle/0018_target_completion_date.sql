-- CR (2026-12-28): target date of completion surfaced on the register, with
-- a "due by" date filter. Nullable; no default so legacy rows stay valid.
-- Idempotent — safe to re-run on an environment that has already been upgraded.

ALTER TABLE "toll_plazas"
  ADD COLUMN IF NOT EXISTS "target_completion_date" date;
