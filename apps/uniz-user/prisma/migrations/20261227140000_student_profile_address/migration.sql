-- The portal has always shown an editable Address field, but there was no column
-- to hold it, so saving it failed with "No allowed profile fields to update".
ALTER TABLE "StudentProfile" ADD COLUMN IF NOT EXISTS "address" TEXT NOT NULL DEFAULT '';
