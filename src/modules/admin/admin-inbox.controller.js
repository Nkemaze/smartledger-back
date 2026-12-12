import { asyncHandler } from "../../utils/async-handler.js";
import * as adminInboxService from "./admin-inbox.service.js";

export const listConversations = asyncHandler(async (_req, res) => {
  const data = await adminInboxService.listConversations();
  return res.json({ success: true, data });
});

export const unreadCount = asyncHandler(async (_req, res) => {
  const count = await adminInboxService.getUnreadCount();
  return res.json({ success: true, data: { count } });
});

export const getThread = asyncHandler(async (req, res) => {
  const data = await adminInboxService.getThread(req.params.phone);
  return res.json({ success: true, data });
});

export const sendReply = asyncHandler(async (req, res) => {
  const data = await adminInboxService.sendReply(req.params.phone, req.validated.body.text);
  return res.status(202).json({ success: true, data, notice: "Accepted by local development adapter; not delivered to WhatsApp." });
});
