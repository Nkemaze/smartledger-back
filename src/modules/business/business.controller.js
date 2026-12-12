import { asyncHandler } from "../../utils/async-handler.js";
import { getBusinessId } from "../../middleware/auth.middleware.js";
import * as businessService from "./business.service.js";

export const getBusiness = asyncHandler(async (req, res) => {
  const business = await businessService.getBusiness(getBusinessId(req));
  return res.json({ success: true, data: business });
});

export const updateBusiness = asyncHandler(async (req, res) => {
  const business = await businessService.updateBusiness(getBusinessId(req), req.validated.body);
  return res.json({ success: true, data: business });
});
