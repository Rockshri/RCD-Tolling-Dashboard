-- CR-04: Forest Issues + contractor details (service-layer rule for "only when
-- Status of System Integrator = RFP Floated"; CHECK handles the simpler
-- intra-row invariants). All columns nullable so the 92 imported rows remain
-- valid without back-fill.

CREATE TYPE "public"."forest_issue" AS ENUM('Yes', 'No');--> statement-breakpoint

ALTER TABLE "toll_plazas" ADD COLUMN "forest_issue" "forest_issue";--> statement-breakpoint
ALTER TABLE "toll_plazas" ADD COLUMN "forest_issue_text" text;--> statement-breakpoint
ALTER TABLE "toll_plazas" ADD COLUMN "contractor_name" text;--> statement-breakpoint
ALTER TABLE "toll_plazas" ADD COLUMN "contractor_contact" text;--> statement-breakpoint

-- Yes ⇒ text present (1–500 trimmed chars); No or NULL ⇒ text must be NULL.
-- IS NOT DISTINCT FROM / coalesce keep the whole expression true or false
-- (never NULL), closing the "NULL slips through CHECK" hole.
ALTER TABLE "toll_plazas" ADD CONSTRAINT "forest_issue_text_chk" CHECK ((
  ("forest_issue" IS NOT DISTINCT FROM 'Yes' AND coalesce(length(btrim("forest_issue_text")), 0) BETWEEN 1 AND 500)
  OR ("forest_issue" IS DISTINCT FROM 'Yes' AND "forest_issue_text" IS NULL)
));--> statement-breakpoint

ALTER TABLE "toll_plazas" ADD CONSTRAINT "contractor_name_chk" CHECK (
  "contractor_name" IS NULL OR length(btrim("contractor_name")) BETWEEN 2 AND 100
);--> statement-breakpoint

ALTER TABLE "toll_plazas" ADD CONSTRAINT "contractor_contact_chk" CHECK (
  "contractor_contact" IS NULL OR "contractor_contact" ~ '^[6-9][0-9]{9}$'
);
