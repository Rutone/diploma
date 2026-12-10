-- Хүлээн авсан санаачилгын хэрэгжилтийн явцыг нийтэд тайлагнах (үр дүнгийн хэсэг).
-- CreateEnum
CREATE TYPE "ImplStage" AS ENUM ('PLANNED', 'IN_PROGRESS', 'DONE', 'STALLED');

-- AlterTable
ALTER TABLE "initiative" ADD COLUMN     "impl_stage" "ImplStage",
ADD COLUMN     "implemented_at" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "initiative_update" (
    "id" SERIAL NOT NULL,
    "initiative_id" INTEGER NOT NULL,
    "stage" "ImplStage" NOT NULL,
    "body" TEXT NOT NULL,
    "author_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "initiative_update_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "initiative_update_initiative_id_created_at_idx" ON "initiative_update"("initiative_id", "created_at");

-- AddForeignKey
ALTER TABLE "initiative_update" ADD CONSTRAINT "initiative_update_initiative_id_fkey" FOREIGN KEY ("initiative_id") REFERENCES "initiative"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "initiative_update" ADD CONSTRAINT "initiative_update_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Өмнө нь «хүлээн авсан» эсвэл «хугацаа товлосон» хариу авсан санаачилгууд
-- хэрэгжилтийн «Төлөвлөсөн» шатнаас эхэлнэ.
UPDATE "initiative" i SET "impl_stage" = 'PLANNED'
WHERE i."status" = 'ANSWERED'
  AND (SELECT r."outcome" FROM "response" r WHERE r."initiative_id" = i."id"
       ORDER BY r."created_at" DESC LIMIT 1) IN ('ACCEPTED', 'SCHEDULED');
