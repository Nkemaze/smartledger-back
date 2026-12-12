import { getBusinessId } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import * as subscriptionsService from "./subscriptions.service.js";

export const getSubscription = asyncHandler(async (req, res) => {
  const data = await subscriptionsService.getSubscription(getBusinessId(req));
  return res.json({ success: true, data });
});

export function getPlans(_req, res) {
  return res.json({ success: true, data: subscriptionsService.getPlans() });
}

export const selectPlan = asyncHandler(async (req, res) => {
  const data = await subscriptionsService.selectPlan(getBusinessId(req), req.validated.body.plan, req.validated.body.billingCycle);
  return res.json({ success: true, data, notice: "Local development plan activation does not collect payment." });
});

export const startTrial = asyncHandler(async (req, res) => {
  const data = await subscriptionsService.startTrial(getBusinessId(req));
  return res.json({ success: true, data });
});
