import { getBusinessId } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import * as notificationsService from "./notifications.service.js";

export const listNotifications = asyncHandler(async (req, res) => {
  const data = await notificationsService.listNotifications(getBusinessId(req), req.validated.query);
  return res.json({ success: true, data });
});

export const unreadCount = asyncHandler(async (req, res) => {
  const count = await notificationsService.unreadCount(getBusinessId(req));
  return res.json({ success: true, data: { count } });
});

export const markAsRead = asyncHandler(async (req, res) => {
  const data = await notificationsService.markAsRead(getBusinessId(req), req.params.id);
  return res.json({ success: true, data });
});

export const markAllAsRead = asyncHandler(async (req, res) => {
  const result = await notificationsService.markAllAsRead(getBusinessId(req));
  return res.json({ success: true, data: { updatedCount: result.count } });
});
