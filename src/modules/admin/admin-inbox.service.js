import { prisma } from "../../config/prisma.js";
import { sendWhatsAppText } from "../../services/communications.service.js";
import { HttpError } from "../../utils/http-error.js";

function normalizePhone(phone) {
  return phone.replace(/\D/g, "");
}

export async function listConversations() {
  const messages = await prisma.whatsappMessage.findMany({
    where: { businessId: null },
    orderBy: { createdAt: "desc" },
    take: 2000,
  });
  const grouped = new Map();
  for (const message of messages) {
    const conversation = grouped.get(message.contactPhone) ?? {
      contactPhone: message.contactPhone,
      contactName: message.contactName,
      lastMessage: message.text,
      lastDirection: message.direction,
      lastAt: message.createdAt,
      unreadCount: 0,
    };
    if (message.direction === "INBOUND" && message.status !== "read") conversation.unreadCount += 1;
    grouped.set(message.contactPhone, conversation);
  }
  return [...grouped.values()];
}

export async function getUnreadCount() {
  return prisma.whatsappMessage.count({ where: { businessId: null, direction: "INBOUND", status: { not: "read" } } });
}

export async function getThread(contactPhone) {
  const phone = normalizePhone(contactPhone);
  await prisma.whatsappMessage.updateMany({
    where: { businessId: null, contactPhone: phone, direction: "INBOUND", status: { not: "read" } },
    data: { status: "read" },
  });
  return prisma.whatsappMessage.findMany({ where: { businessId: null, contactPhone: phone }, orderBy: { createdAt: "asc" } });
}

export async function sendReply(contactPhone, text) {
  const phone = normalizePhone(contactPhone);
  if (phone.length < 8) throw new HttpError(400, "INVALID_PHONE", "A valid phone number is required.");
  const reply = text.trim();
  if (!reply) throw new HttpError(400, "MESSAGE_REQUIRED", "Reply text is required.");
  const result = await sendWhatsAppText(phone, reply);
  return prisma.whatsappMessage.create({
    data: { businessId: null, contactPhone: phone, direction: "OUTBOUND", text: reply, status: result.status, messageType: "text" },
  });
}
