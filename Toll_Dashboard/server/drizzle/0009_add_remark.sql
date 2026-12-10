-- Add free-text Remark column to toll_plazas. Shown after Name of Toll Operator
-- in the register. Nullable; existing rows get NULL.
ALTER TABLE "toll_plazas" ADD COLUMN "remark" text;
