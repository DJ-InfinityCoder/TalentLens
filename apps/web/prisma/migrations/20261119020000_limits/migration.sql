ALTER TABLE "Candidate" ADD COLUMN "fingerprint" TEXT[] DEFAULT ARRAY[]::TEXT[];
CREATE TABLE "RateLimit" ("id" TEXT PRIMARY KEY, "count" INTEGER NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL);
CREATE INDEX "RateLimit_expiresAt_idx" ON "RateLimit"("expiresAt");
