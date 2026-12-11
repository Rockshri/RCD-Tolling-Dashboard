-- CR-05 Update 2: add "Notified" to Status of Toll Notification, placed
-- immediately before "Not Feasible" (tone = done, green). Idempotent: shifts
-- sort_order up by one only when "Notified" is not already present, and uses
-- NOT EXISTS so running the migration twice does not duplicate the row or
-- re-shift. Does not touch rows in any other status field.
--
-- Fresh-database guard (2026-12-11): this migration must be a no-op when
-- "Not Feasible" has not been seeded yet, otherwise the INSERT below picks
-- up a NULL sort_order from the missing reference row and trips the
-- NOT NULL constraint. On a fresh deploy the seed script creates both rows
-- with their final sort_orders directly.

UPDATE "status_options"
   SET "sort_order" = "sort_order" + 1
 WHERE "field" = 'toll_notification'
   AND "sort_order" >= (
     SELECT "sort_order" FROM "status_options"
      WHERE "field" = 'toll_notification' AND "label" = 'Not Feasible'
   )
   AND NOT EXISTS (
     SELECT 1 FROM "status_options"
      WHERE "field" = 'toll_notification' AND "label" = 'Notified'
   );--> statement-breakpoint

INSERT INTO "status_options" ("field", "label", "tone", "sort_order")
SELECT 'toll_notification', 'Notified', 'done',
       (SELECT "sort_order" - 1 FROM "status_options"
         WHERE "field" = 'toll_notification' AND "label" = 'Not Feasible')
 WHERE NOT EXISTS (
     SELECT 1 FROM "status_options"
      WHERE "field" = 'toll_notification' AND "label" = 'Notified'
   )
   AND EXISTS (
     SELECT 1 FROM "status_options"
      WHERE "field" = 'toll_notification' AND "label" = 'Not Feasible'
   )
ON CONFLICT ("field", "label") DO NOTHING;
