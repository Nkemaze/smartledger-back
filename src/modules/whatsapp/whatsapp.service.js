import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";
import { getWhatsAppStatus, isValidWhatsAppSignature, sendWhatsAppTemplate, sendWhatsAppText, verifyWhatsAppHandshake } from "../../services/communications.service.js";
import { computeDailySummary } from "../../jobs/daily-sales-summary.job.js";

function normalizePhone(phone) {
  return phone.replace(/\D/g, "");
}

export { getWhatsAppStatus, isValidWhatsAppSignature, verifyWhatsAppHandshake };

export async function listMessages(businessId, limit = 100) {
  return prisma.whatsappMessage.findMany({ where: { businessId }, orderBy: { createdAt: "desc" }, take: limit });
}

export async function sendMessage(businessId, to, { text, templateName, parameters = [] }) {
  const destination = normalizePhone(to);
  const result = text
    ? await sendWhatsAppText(destination, text)
    : await sendWhatsAppTemplate(destination, templateName, parameters);
  return prisma.whatsappMessage.create({
    data: {
      businessId,
      contactPhone: destination,
      direction: "OUTBOUND",
      text: text ?? `[template:${templateName}] ${parameters.join(" | ")}`,
      status: result.status,
      messageType: text ? "text" : "template",
    },
  });
}

export async function listConversations(businessId) {
  const messages = await prisma.whatsappMessage.findMany({ where: { businessId }, orderBy: { createdAt: "desc" }, take: 2000 });
  const conversations = new Map();
  for (const message of messages) {
    const conversation = conversations.get(message.contactPhone) ?? {
      contactPhone: message.contactPhone,
      contactName: message.contactName,
      lastMessage: message.text,
      lastDirection: message.direction,
      lastAt: message.createdAt,
      unreadCount: 0,
    };
    if (message.direction === "INBOUND" && message.status !== "read") conversation.unreadCount += 1;
    conversations.set(message.contactPhone, conversation);
  }
  return [...conversations.values()];
}

export async function getConversation(businessId, contactPhone) {
  const phone = normalizePhone(contactPhone);
  await prisma.whatsappMessage.updateMany({
    where: { businessId, contactPhone: phone, direction: "INBOUND", status: { not: "read" } },
    data: { status: "read" },
  });
  return prisma.whatsappMessage.findMany({ where: { businessId, contactPhone: phone }, orderBy: { createdAt: "asc" } });
}

export async function getDailySummarySettings(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { phone: true, dailySummaryEnabled: true } });
  if (!user) throw new HttpError(404, "USER_NOT_FOUND", "User was not found.");
  return {
    enabled: user.dailySummaryEnabled,
    phone: user.phone,
    schedule: process.env.DAILY_SUMMARY_CRON ?? "0 20 * * *",
    timezone: process.env.DAILY_SUMMARY_TZ ?? "Africa/Douala",
    ...getWhatsAppStatus(),
  };
}

export async function updateDailySummarySettings(userId, enabled) {
  const user = await prisma.user.update({ where: { id: userId }, data: { dailySummaryEnabled: enabled } });
  return getDailySummarySettings(user.id);
}

export async function recordInbound(payload) {
  const value = payload?.entry?.[0]?.changes?.[0]?.value;
  const message = value?.messages?.[0];
  if (!message?.from || (!message.text?.body && message.type === "text")) return { received: false };

  const phone = normalizePhone(message.from);
  if (phone.length < 8) return { received: false };
  const [customer, user] = await Promise.all([
    prisma.customer.findMany({ where: { phone: { not: null } }, select: { id: true, name: true, phone: true, businessId: true }, take: 5000 }),
    prisma.user.findMany({ where: { phone: { not: "" } }, select: { name: true, phone: true, businessId: true }, take: 5000 }),
  ]);
  const suffix = phone.slice(-8);
  const matchedCustomer = customer.find((entry) => normalizePhone(entry.phone ?? "").endsWith(suffix));
  const matchedUser = user.find((entry) => normalizePhone(entry.phone).endsWith(suffix));
  const contact = matchedCustomer ?? matchedUser;
  const text = message.text?.body ?? message.image?.caption ?? `[${message.type ?? "unknown"}]`;
  const stored = await prisma.whatsappMessage.create({
    data: {
      businessId: contact?.businessId ?? null,
      customerId: matchedCustomer?.id ?? null,
      contactPhone: phone,
      contactName: contact?.name ?? null,
      direction: "INBOUND",
      text: text.slice(0, 4000),
      messageType: message.type ?? "text",
      status: "received",
      providerMsgId: message.id ?? null,
    },
  });
  return { received: true, id: stored.id };
}

export async function recordDeliveryStatuses(payload) {
  const statuses = payload?.entry?.[0]?.changes?.[0]?.value?.statuses ?? [];
  for (const status of statuses) {
    if (!status.id || !["sent", "delivered", "read", "failed"].includes(status.status)) continue;
    await prisma.whatsappMessage.updateMany({ where: { providerMsgId: status.id }, data: { status: status.status } });
  }
  return statuses.length;
}

export async function sendDailySummaryNow(userId, businessId) {
  const [user, business] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { phone: true, dailySummaryEnabled: true } }),
    prisma.business.findUnique({ where: { id: businessId }, select: { id: true, name: true, currency: true } }),
  ]);
  if (!user || !business) throw new HttpError(404, "SUMMARY_TARGET_NOT_FOUND", "User or business was not found.");
  if (!user.phone) throw new HttpError(400, "PHONE_REQUIRED", "Your account has no phone number.");
  const summary = await computeDailySummary(businessId, new Date());
  const currency = business.currency ?? "XAF";
  const text = `${business.name} daily summary (${summary.date}): income ${summary.income.toLocaleString()} ${currency}, expenses ${summary.expenses.toLocaleString()} ${currency}, profit ${summary.profit.toLocaleString()} ${currency}, ${summary.transactionCount} transactions.`;
  const result = await sendWhatsAppText(user.phone, text);
  const message = await prisma.whatsappMessage.create({
    data: { businessId, contactPhone: normalizePhone(user.phone), direction: "OUTBOUND", text, status: result.status, messageType: "text" },
  });
  return { messageId: message.id, summary, enabled: user.dailySummaryEnabled, delivery: "local_only" };
}
