ALTER TABLE "Candidate" ADD COLUMN "runId" TEXT, ADD COLUMN "runRubricId" TEXT, ADD COLUMN "sourceUrl" TEXT, ADD COLUMN "sheetData" JSONB;
ALTER TABLE "Evaluation" ADD COLUMN "criteriaResults" JSONB, ADD COLUMN "fairnessReport" JSONB;
