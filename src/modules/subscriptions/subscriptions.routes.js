import { Router } from "express";
import { authMiddleware, requireRoles } from "../../middleware/auth.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as subscriptionsController from "./subscriptions.controller.js";
import { selectPlanSchema } from "./subscriptions.validation.js";

export const subscriptionsRouter = Router();

subscriptionsRouter.use(authMiddleware);
subscriptionsRouter.get("/plans", subscriptionsController.getPlans);
subscriptionsRouter.get("/", subscriptionsController.getSubscription);
subscriptionsRouter.post("/select-plan", requireRoles("OWNER"), validate(selectPlanSchema), subscriptionsController.selectPlan);
subscriptionsRouter.post("/start-trial", requireRoles("OWNER"), subscriptionsController.startTrial);
