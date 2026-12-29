-- One catalog row per official code, shared across semesters and branches.
ALTER TABLE "Subject" ADD COLUMN IF NOT EXISTS "fromUpload" BOOLEAN NOT NULL DEFAULT false;

-- A shared subject no longer says which branch a registration belongs to.
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "branch" TEXT;

-- The same code may be offered to two years of a branch in one semester.
DROP INDEX IF EXISTS "BranchAllocation_branch_subjectId_semesterId_key";
CREATE UNIQUE INDEX IF NOT EXISTS "BranchAllocation_branch_subjectId_semesterId_academicYear_key"
  ON "BranchAllocation"("branch", "subjectId", "semesterId", "academicYear");
