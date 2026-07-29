ALTER TABLE "DesignProject"
  ADD COLUMN "approvedVersion" INTEGER,
  ADD COLUMN "approvedSnapshot" JSONB,
  ADD COLUMN "archivedAt" TIMESTAMP(3);

ALTER TABLE "DesignProject"
  ADD CONSTRAINT "DesignProject_approval_snapshot_check"
  CHECK (
    ("approvedAt" IS NULL AND "approvedVersion" IS NULL AND "approvedSnapshot" IS NULL)
    OR
    ("approvedAt" IS NOT NULL AND "approvedVersion" IS NOT NULL AND "approvedVersion" > 0 AND "approvedSnapshot" IS NOT NULL)
  );

CREATE INDEX "DesignProject_ownerUserId_status_updatedAt_idx"
  ON "DesignProject"("ownerUserId", "status", "updatedAt");
