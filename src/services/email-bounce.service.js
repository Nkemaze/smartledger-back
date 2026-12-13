import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "../config/prisma.js";
import { HttpError } from "../utils/http-error.js";

function verifySignature(rawBody, signature) {
  const secret = process.env.EMAIL_BOUNCE_WEBHOOK_SECRET?.trim();
  if (!secret) throw new HttpError(503, "EMAIL_BOUNCE_WEBHOOK_NOT_CONFIGURED", "Configure EMAIL_BOUNCE_WEBHOOK_SECRET.");
  if (!signature || !Buffer.isBuffer(rawBody)) throw new HttpError(401, "INVALID_EMAIL_BOUNCE_SIGNATURE", "Invalid bounce webhook signature.");

  const supplied = signature.replace(/^sha256=/, "");
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const suppliedBuffer = Buffer.from(supplied, "hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  if (suppliedBuffer.length !== expectedBuffer.length || !timingSafeEqual(suppliedBuffer, expectedBuffer)) {
    throw new HttpError(401, "INVALID_EMAIL_BOUNCE_SIGNATURE", "Invalid bounce webhook signature.");
  }
}

export async function recordEmailBounce(rawBody, signature, payload) {
  verifySignature(rawBody, signature);
  const recipient = String(payload?.recipient ?? "").trim().toLowerCase();
  if (!recipient || recipient.length > 254) {
    throw new HttpError(400, "INVALID_BOUNCE_PAYLOAD", "Recipient is required.");
  }

  const providerMessageId = payload.providerMessageId ? String(payload.providerMessageId).slice(0, 500) : null;
  const emailOutbox = providerMessageId
    ? await prisma.emailOutbox.findFirst({ where: { providerMessageId } })
    : null;

  await prisma.$transaction(async (tx) => {
    await tx.emailBounce.create({
      data: {
        emailOutboxId: emailOutbox?.id ?? null,
        providerMessageId,
        recipient,
        status: String(payload.status ?? "BOUNCED").slice(0, 100),
        reason: payload.reason ? String(payload.reason).slice(0, 1000) : null,
      },
    });
    if (emailOutbox) {
      await tx.emailOutbox.update({
        where: { id: emailOutbox.id },
        data: { status: "BOUNCED", bouncedAt: new Date(), lastError: "EMAIL_BOUNCED" },
      });
    }
  });

  return { recorded: true };
}
