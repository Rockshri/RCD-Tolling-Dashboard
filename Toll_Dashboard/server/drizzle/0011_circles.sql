-- CR-06: Zone → Circle → Division hierarchy.
-- `circles` sits between zones and divisions. divisions.circle_id is nullable
-- so the migration is non-destructive; the backfill script
-- (apply-circle-mapping) assigns every existing division to its circle.

CREATE TABLE IF NOT EXISTS "circles" (
  "id"      serial PRIMARY KEY NOT NULL,
  "name"    text NOT NULL,
  "zone_id" integer,
  CONSTRAINT "circles_name_unique" UNIQUE("name"),
  CONSTRAINT "circles_zone_id_zones_id_fk"
    FOREIGN KEY ("zone_id") REFERENCES "zones"("id")
);--> statement-breakpoint

ALTER TABLE "divisions" ADD COLUMN "circle_id" integer;--> statement-breakpoint
ALTER TABLE "divisions" ADD CONSTRAINT "divisions_circle_id_circles_id_fk"
  FOREIGN KEY ("circle_id") REFERENCES "circles"("id");
