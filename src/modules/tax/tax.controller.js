import { getBusinessId } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import * as taxService from "./tax.service.js";

export const getTaxSummary = asyncHandler(async (req, res) => {
  const data = await taxService.getTaxSummary(getBusinessId(req));
  return res.json({ success: true, data });
});

export const getVatLedger = asyncHandler(async (req, res) => {
  const data = await taxService.getVatLedger(getBusinessId(req), req.validated.query.period);
  return res.json({ success: true, data });
});

export const listFilings = asyncHandler(async (req, res) => {
  const data = await taxService.listFilings(getBusinessId(req));
  return res.json({ success: true, data });
});

export const createFiling = asyncHandler(async (req, res) => {
  const data = await taxService.createFiling(getBusinessId(req), req.validated.body);
  return res.status(201).json({ success: true, data });
});

export const updateFiling = asyncHandler(async (req, res) => {
  const data = await taxService.updateFiling(getBusinessId(req), req.params.id, req.validated.body);
  return res.json({ success: true, data });
});
