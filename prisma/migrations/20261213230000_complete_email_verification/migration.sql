ALTER TABLE "email_outbox"
  ADD COLUMN "providerMessageId" TEXT,
  ADD COLUMN "bouncedAt" TIMESTAMP(3);

CREATE TABLE "email_bounces" (
  "id" TEXT NOT NULL,
  "emailOutboxId" TEXT,
  "providerMessageId" TEXT,
  "recipient" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "reason" TEXT,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "email_bounces_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "verification_abuse_records" (
  "id" TEXT NOT NULL,
  "scopeType" TEXT NOT NULL,
  "scopeKeyHash" TEXT NOT NULL,
  "requestCount" INTEGER NOT NULL DEFAULT 0,
  "windowStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "blockedUntil" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "verification_abuse_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "verification_abuse_records_scopeType_scopeKeyHash_key"
  ON "verification_abuse_records"("scopeType", "scopeKeyHash");
CREATE INDEX "verification_abuse_records_blockedUntil_idx"
  ON "verification_abuse_records"("blockedUntil");
CREATE INDEX "email_bounces_recipient_receivedAt_idx"
  ON "email_bounces"("recipient", "receivedAt");
CREATE INDEX "email_bounces_providerMessageId_idx"
  ON "email_bounces"("providerMessageId");

ALTER TABLE "email_bounces"
  ADD CONSTRAINT "email_bounces_emailOutboxId_fkey"
  FOREIGN KEY ("emailOutboxId") REFERENCES "email_outbox"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
