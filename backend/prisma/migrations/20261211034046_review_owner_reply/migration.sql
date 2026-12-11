-- DropIndex
DROP INDEX "reviews_venue_id_idx";

-- AlterTable
ALTER TABLE "reviews" ADD COLUMN     "owner_replied_at" TIMESTAMPTZ,
ADD COLUMN     "owner_reply" TEXT;

-- CreateIndex
CREATE INDEX "reviews_venue_id_created_at_idx" ON "reviews"("venue_id", "created_at");

-- Hand-written (Prisma has no syntax for CHECK constraints): a rating outside 1–5 is refused by
-- the database itself, whatever code path writes it.
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_rating_range" CHECK ("rating" BETWEEN 1 AND 5);
