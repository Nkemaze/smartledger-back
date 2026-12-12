import { Router } from "express";
import { authMiddleware, requireRoles } from "../../middleware/auth.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as whatsappController from "./whatsapp.controller.js";
import { dailySummarySettingsSchema, replySchema, sendMessageSchema } from "./whatsapp.validation.js";

export const whatsappRouter = Router();

// Provider callbacks use a shared-secret signature instead of a user JWT.
whatsappRouter.get("/webhook", whatsappController.webhookVerify);
whatsappRouter.post("/webhook", whatsappController.webhookReceive);
whatsappRouter.use(authMiddleware);
whatsappRouter.get("/status", whatsappController.getStatus);
whatsappRouter.get("/messages", whatsappController.listMessages);
whatsappRouter.get("/conversations", whatsappController.listConversations);
whatsappRouter.get("/conversations/:phone", whatsappController.getConversation);
whatsappRouter.post("/conversations/:phone/reply", requireRoles("OWNER", "ACCOUNTANT"), validate(replySchema), whatsappController.sendReply);
whatsappRouter.post("/send", requireRoles("OWNER", "ACCOUNTANT"), validate(sendMessageSchema), whatsappController.sendMessage);
whatsappRouter.get("/daily-summary", whatsappController.getDailySummarySettings);
whatsappRouter.patch("/daily-summary", validate(dailySummarySettingsSchema), whatsappController.updateDailySummarySettings);
whatsappRouter.post("/daily-summary/test", whatsappController.testDailySummary);
