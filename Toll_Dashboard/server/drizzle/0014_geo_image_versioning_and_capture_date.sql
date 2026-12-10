-- CR-UI (2026-12-10): geo_image versioning + capture date.
--
-- When a new geo_image (or pdf) is uploaded for a plaza that already has
-- active files of the same kind, the older rows are MARKED SUPERSEDED
-- instead of being deleted. The file on disk is kept so a reviewer can
-- always see the previous photo and compare it to the current one.
--
-- captured_at carries the EXIF `DateTimeOriginal` (the moment the phone /
-- camera took the picture); nullable because WhatsApp forwards and screen
-- captures strip EXIF. Shown in the list and in the lightbox alongside
-- the upload timestamp.

ALTER TABLE "plaza_files"
  ADD COLUMN "superseded_at" timestamp with time zone,
  ADD COLUMN "superseded_by" integer,
  ADD COLUMN "captured_at"   timestamp with time zone;
--> statement-breakpoint

ALTER TABLE "plaza_files"
  ADD CONSTRAINT "plaza_files_superseded_by_fkey"
  FOREIGN KEY ("superseded_by") REFERENCES "plaza_files"("id") ON DELETE SET NULL;
