import { HttpError } from "../../utils/http-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import * as adminService from "./admin.service.js";

export const getDashboardStats = asyncHandler(async (_req, res) => {
  const data = await adminService.getDashboardStats();
  return res.json({ success: true, data });
});

export const listBusinesses = asyncHandler(async (req, res) => {
  const data = await adminService.listBusinesses(req.validated.query);
  return res.json({ success: true, data });
});

export const getBusinessDetail = asyncHandler(async (req, res) => {
  const data = await adminService.getBusinessDetail(req.params.id);
  return res.json({ success: true, data });
});

export const listUsers = asyncHandler(async (req, res) => {
  const data = await adminService.listUsers(req.validated.query);
  return res.json({ success: true, data });
});

export const setUserActive = asyncHandler(async (req, res) => {
  if (req.params.id === req.user.userId && req.validated.body.isActive === false) {
    throw new HttpError(400, "CANNOT_DISABLE_SELF", "You cannot deactivate your own platform admin account.");
  }
  const data = await adminService.setUserActive(req.params.id, req.validated.body.isActive);
  return res.json({ success: true, data });
});

export const extendSubscription = asyncHandler(async (req, res) => {
  const data = await adminService.extendSubscription(req.params.id, req.validated.body.days);
  return res.json({ success: true, data });
});
