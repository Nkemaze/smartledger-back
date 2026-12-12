import { getBusinessId } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import * as userService from "./user.service.js";

export const listStaff = asyncHandler(async (req, res) => {
  const staff = await userService.listStaff(getBusinessId(req));
  return res.json({ success: true, data: staff });
});

export const addStaff = asyncHandler(async (req, res) => {
  const staff = await userService.addStaff(getBusinessId(req), req.validated.body);
  return res.status(201).json({ success: true, data: staff });
});

export const updateStaffRole = asyncHandler(async (req, res) => {
  const staff = await userService.updateStaffRole(getBusinessId(req), req.params.id, req.validated.body);
  return res.json({ success: true, data: staff });
});

export const updateStaff = asyncHandler(async (req, res) => {
  const staff = await userService.updateStaff(getBusinessId(req), req.params.id, req.validated.body);
  return res.json({ success: true, data: staff });
});

export const getStaffPerformance = asyncHandler(async (req, res) => {
  const performance = await userService.getStaffPerformance(getBusinessId(req), req.params.id);
  return res.json({ success: true, data: performance });
});

export const removeStaff = asyncHandler(async (req, res) => {
  const staff = await userService.removeStaff(getBusinessId(req), req.params.id);
  return res.json({ success: true, data: staff });
});
