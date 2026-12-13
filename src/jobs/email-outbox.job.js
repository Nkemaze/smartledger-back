import { prisma } from "../config/prisma.js";
import { sendEmail } from "../services/email.service.js";

const MAX_ATTEMPTS = 5;

export async function processEmailOutbox() {
  const now = new Date();
  const pending = await prisma.emailOutbox.findFirst({
    where: {
      status: { in: ["PENDING"] },
      nextAttemptAt: { lte: now },
    },
    orderBy: { createdAt: "asc" },
  });

  if (!pending) return { processed: 0 };

  const claimed = await prisma.emailOutbox.updateMany({
    where: { id: pending.id, status: "PENDING" },
    data: { status: "PROCESSING", attempts: { increment: 1 } },
  });
  if (claimed.count !== 1) return { processed: 0 };

  try {
    const delivery = await sendEmail({
      to: pending.to,
      subject: pending.subject,
      text: pending.text,
      html: pending.html,
    });
    await prisma.emailOutbox.update({
      where: { id: pending.id },
      data: { status: "SENT", sentAt: new Date(), providerMessageId: delivery.providerMessageId, lastError: null },
    });
    return { processed: 1 };
  } catch (error) {
    const attempts = pending.attempts + 1;
    const failed = attempts >= MAX_ATTEMPTS;
    const retryDelayMs = Math.min(60_000 * (2 ** (attempts - 1)), 30 * 60 * 1000);
    await prisma.emailOutbox.update({
      where: { id: pending.id },
      data: {
        status: failed ? "FAILED" : "PENDING",
        nextAttemptAt: failed ? pending.nextAttemptAt : new Date(Date.now() + retryDelayMs),
        lastError: error?.code ?? "EMAIL_DELIVERY_FAILED",
      },
    });
    return { processed: 1, retryScheduled: !failed };
  }
}

export function startEmailOutboxWorker() {
  const intervalMs = Number(process.env.EMAIL_OUTBOX_INTERVAL_MS ?? 60_000);
  const safeIntervalMs = Number.isFinite(intervalMs) && intervalMs >= 1_000 ? intervalMs : 60_000;

  void processEmailOutbox().catch(() => {});
  const timer = setInterval(() => {
    void processEmailOutbox().catch(() => {});
  }, safeIntervalMs);
  timer.unref?.();
  return timer;
}
