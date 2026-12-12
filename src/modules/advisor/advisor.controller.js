import { getBusinessId } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import * as advisorService from "./advisor.service.js";

export const getInsights = asyncHandler(async (req, res) => {
  const data = await advisorService.getInsights(getBusinessId(req));
  return res.json({ success: true, data });
});

export const chat = asyncHandler(async (req, res) => {
  const data = await advisorService.chat(getBusinessId(req), req.validated.body.message);
  return res.json({ success: true, data });
});
