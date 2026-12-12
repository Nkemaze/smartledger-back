import { getBusinessId } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { HttpError } from "../../utils/http-error.js";
import * as whatsappService from "./whatsapp.service.js";

export function webhookVerify(req, res) {
  const challenge = whatsappService.verifyWhatsAppHandshake(
    req.query["hub.mode"], req.query["hub.verify_token"], req.query["hub.challenge"],
  );
  if (!challenge) throw new HttpError(403, "WEBHOOK_VERIFICATION_FAILED", "Webhook verification failed.");
  return res.status(200).type("text/plain").send(challenge);
}

export const webhookReceive = asyncHandler(async (req, res) => {
  if (!whatsappService.isValidWhatsAppSignature(req.rawBody, req.get("x-hub-signature-256"))) {
    throw new HttpError(401, "INVALID_WEBHOOK_SIGNATURE", "Webhook signature is invalid or webhook secret is not configured.");
  }
  const result = await whatsappService.recordInbound(req.body);
  await whatsappService.recordDeliveryStatuses(req.body);
  return res.status(200).json({ received: result.received });
});

export function getStatus(_req, res) {
  return res.json({ success: true, data: whatsappService.getWhatsAppStatus() });
}

export const listMessages = asyncHandler(async (req, res) => {
  const data = await whatsappService.listMessages(getBusinessId(req));
  return res.json({ success: true, data });
});

export const listConversations = asyncHandler(async (req, res) => {
  const data = await whatsappService.listConversations(getBusinessId(req));
  return res.json({ success: true, data });
});

export const getConversation = asyncHandler(async (req, res) => {
  const data = await whatsappService.getConversation(getBusinessId(req), req.params.phone);
  return res.json({ success: true, data });
});

export const sendMessage = asyncHandler(async (req, res) => {
  const data = await whatsappService.sendMessage(getBusinessId(req), req.validated.body.to, req.validated.body);
  return res.status(202).json({ success: true, data, notice: "Accepted by local development adapter; not delivered to WhatsApp." });
});

export const sendReply = asyncHandler(async (req, res) => {
  const data = await whatsappService.sendMessage(getBusinessId(req), req.params.phone, { text: req.validated.body.text });
  return res.status(202).json({ success: true, data, notice: "Accepted by local development adapter; not delivered to WhatsApp." });
});

export const getDailySummarySettings = asyncHandler(async (req, res) => {
  const data = await whatsappService.getDailySummarySettings(req.user.userId);
  return res.json({ success: true, data });
});

export const updateDailySummarySettings = asyncHandler(async (req, res) => {
  const data = await whatsappService.updateDailySummarySettings(req.user.userId, req.validated.body.enabled);
  return res.json({ success: true, data });
});

export const testDailySummary = asyncHandler(async (req, res) => {
  const data = await whatsappService.sendDailySummaryNow(req.user.userId, getBusinessId(req));
  return res.status(202).json({ success: true, data, notice: "Accepted by local development adapter; not delivered to WhatsApp." });
});
