-- CR-06 follow-up: DB-level guarantee that a division's circle agrees with its
-- zone. CHECK constraints can't reference other tables in Postgres, so this is
-- a BEFORE INSERT/UPDATE trigger on `divisions`. Reject the row if the
-- division's `zone_id` and the circle's `zone_id` are both set and disagree.
-- Rows where either side is NULL pass (so partial backfills don't break).

CREATE OR REPLACE FUNCTION check_division_circle_zone_consistency()
RETURNS trigger AS $$
DECLARE
  circle_zone_id INTEGER;
BEGIN
  IF NEW.circle_id IS NULL OR NEW.zone_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT zone_id INTO circle_zone_id FROM circles WHERE id = NEW.circle_id;
  IF circle_zone_id IS NOT NULL AND circle_zone_id <> NEW.zone_id THEN
    RAISE EXCEPTION 'Division % has zone_id=% but its circle_id=% belongs to zone_id=%',
      COALESCE(NEW.id::text, '<new>'), NEW.zone_id, NEW.circle_id, circle_zone_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint

DROP TRIGGER IF EXISTS divisions_circle_zone_consistency ON "divisions";--> statement-breakpoint

CREATE TRIGGER divisions_circle_zone_consistency
  BEFORE INSERT OR UPDATE ON "divisions"
  FOR EACH ROW EXECUTE FUNCTION check_division_circle_zone_consistency();
