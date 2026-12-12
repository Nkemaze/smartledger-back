import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware.js";
import { requireActiveSubscription } from "../../middleware/subscription.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as advisorController from "./advisor.controller.js";
import { chatSchema } from "./advisor.validation.js";

export const advisorRouter = Router();

advisorRouter.use(authMiddleware, requireActiveSubscription);
advisorRouter.get("/insights", advisorController.getInsights);
advisorRouter.post("/chat", validate(chatSchema), advisorController.chat);
