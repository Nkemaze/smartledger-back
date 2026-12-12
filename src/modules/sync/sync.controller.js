import { getBusinessId } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import * as syncService from "./sync.service.js";

export const push = asyncHandler(async (req, res) => {
  const data = await syncService.pushChanges(getBusinessId(req), req.user.userId, req.validated.body.changes);
  return res.json({ success: true, data });
});

export const pull = asyncHandler(async (req, res) => {
  const data = await syncService.pullChanges(getBusinessId(req), req.validated.query.since);
  return res.json({ success: true, data });
});
