-- AlterEnum
ALTER TYPE "payment_status" ADD VALUE 'REFUNDED';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "refunded_at" TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "reviews" ADD COLUMN     "removal_reason" TEXT,
ADD COLUMN     "removed_at" TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "deactivated_at" TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "venues" ADD COLUMN     "rejection_reason" TEXT;
