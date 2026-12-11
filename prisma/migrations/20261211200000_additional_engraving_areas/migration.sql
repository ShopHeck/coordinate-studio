-- Additional engraving areas per variant (back of a pendant, inside of a ring).
-- Existing rows become position 0, the primary area, so current designs are unchanged.
ALTER TABLE "EngravingArea" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "EngravingArea" ADD COLUMN "designTemplateId" UUID;
ALTER TABLE "EngravingArea" ADD COLUMN "required" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "EngravingArea" ADD CONSTRAINT "EngravingArea_position_check" CHECK ("position" BETWEEN 0 AND 3);
ALTER TABLE "EngravingArea" ADD CONSTRAINT "EngravingArea_additional_template_check"
  CHECK (("position" = 0 AND "designTemplateId" IS NULL AND "required" = false) OR "position" > 0);

ALTER TABLE "EngravingArea" ADD CONSTRAINT "EngravingArea_designTemplateId_fkey"
  FOREIGN KEY ("designTemplateId") REFERENCES "DesignTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

DROP INDEX IF EXISTS "EngravingArea_productVariantId_idx";
CREATE INDEX "EngravingArea_productVariantId_position_idx" ON "EngravingArea"("productVariantId", "position");
CREATE INDEX "EngravingArea_designTemplateId_idx" ON "EngravingArea"("designTemplateId");
