DO $$ BEGIN
  CREATE TYPE "SubmissionStatus" AS ENUM ('HOD_DRAFT', 'DEAN_REVIEW', 'COE_REVIEW', 'WEBADMIN_REVIEW', 'PUBLISHED', 'SENT_BACK');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "BranchSubmission" (
  "id" UUID NOT NULL,
  "semesterId" TEXT NOT NULL,
  "branch" TEXT NOT NULL,
  "status" "SubmissionStatus" NOT NULL DEFAULT 'HOD_DRAFT',
  "note" TEXT,
  "uploadedBy" TEXT NOT NULL,
  "submittedAt" TIMESTAMP(3),
  "publishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BranchSubmission_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BranchSubmission_semesterId_fkey" FOREIGN KEY ("semesterId")
    REFERENCES "AcademicSemester"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "BranchSubmission_semesterId_branch_key" ON "BranchSubmission"("semesterId", "branch");
CREATE INDEX IF NOT EXISTS "BranchSubmission_status_idx" ON "BranchSubmission"("status");
