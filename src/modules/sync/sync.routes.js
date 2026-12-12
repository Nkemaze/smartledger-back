import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware.js";
import { requireActiveSubscription } from "../../middleware/subscription.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as syncController from "./sync.controller.js";
import { syncPullSchema, syncPushSchema } from "./sync.validation.js";

export const syncRouter = Router();

syncRouter.use(authMiddleware, requireActiveSubscription);
syncRouter.post("/push", validate(syncPushSchema), syncController.push);
syncRouter.get("/pull", validate(syncPullSchema, "query"), syncController.pull);
