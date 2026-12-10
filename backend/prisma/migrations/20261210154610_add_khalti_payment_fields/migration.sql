-- AlterEnum
ALTER TYPE "payment_status" ADD VALUE 'REFUND_REQUIRED';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "expires_at" TIMESTAMPTZ,
ADD COLUMN     "payment_url" TEXT,
ADD COLUMN     "transaction_id" TEXT;
