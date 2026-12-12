import { createHmac, timingSafeEqual } from "node:crypto";
import { HttpError } from "../utils/http-error.js";

function localLogAllowed() {
  return process.env.NODE_ENV !== "production" && process.env.WHATSAPP_DEV_LOG === "true";
}

export function getWhatsAppStatus() {
  return {
    provider: localLogAllowed() ? "development-log" : "none",
    configured: localLogAllowed(),
    deliveryAvailable: false,
    note: "External WhatsApp provider delivery is not configured in this local implementation.",
  };
}

export async function sendWhatsAppText(to, text) {
  if (!localLogAllowed()) {
    throw new HttpError(503, "WHATSAPP_NOT_CONFIGURED", "Enable the local WhatsApp log adapter or configure a provider integration.");
  }
  // Deliberately omit phone/message content from logs.
  console.info("[WHATSAPP DEV ADAPTER] Outbound message accepted by local log adapter.");
  return { provider: "development-log", status: "accepted_locally" };
}

export async function sendWhatsAppTemplate(to, templateName, parameters = []) {
  if (!localLogAllowed()) {
    throw new HttpError(503, "WHATSAPP_NOT_CONFIGURED", "Enable the local WhatsApp log adapter or configure a provider integration.");
  }
  if (!/^[a-z0-9_]{2,100}$/i.test(templateName)) {
    throw new HttpError(400, "INVALID_TEMPLATE", "Template name must contain only letters, numbers, and underscores.");
  }
  console.info("[WHATSAPP DEV ADAPTER] Template message accepted by local log adapter.");
  return { provider: "development-log", status: "accepted_locally", templateName, parameterCount: parameters.length };
}

export function verifyWhatsAppHandshake(mode, token, challenge) {
  const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  if (mode === "subscribe" && expected && token === expected && typeof challenge === "string") return challenge;
  return null;
}

export function isValidWhatsAppSignature(rawBody, signatureHeader) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret || !Buffer.isBuffer(rawBody) || typeof signatureHeader !== "string") return false;
  const match = /^sha256=([a-f0-9]{64})$/i.exec(signatureHeader);
  if (!match) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const received = Buffer.from(match[1], "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}
