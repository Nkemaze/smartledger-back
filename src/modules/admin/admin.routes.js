import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware.js";
import { requirePlatformAdmin } from "../../middleware/admin.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as adminController from "./admin.controller.js";
import * as adminInboxController from "./admin-inbox.controller.js";
import { adminListQuerySchema, extendSubscriptionSchema, setUserActiveSchema } from "./admin.validation.js";
import { replySchema } from "../whatsapp/whatsapp.validation.js";

export const adminRouter = Router();

adminRouter.use(authMiddleware, requirePlatformAdmin);
adminRouter.get("/stats", adminController.getDashboardStats);
adminRouter.get("/businesses", validate(adminListQuerySchema, "query"), adminController.listBusinesses);
adminRouter.get("/businesses/:id", adminController.getBusinessDetail);
adminRouter.get("/users", validate(adminListQuerySchema, "query"), adminController.listUsers);
adminRouter.patch("/users/:id/active", validate(setUserActiveSchema), adminController.setUserActive);
adminRouter.patch("/businesses/:id/subscription", validate(extendSubscriptionSchema), adminController.extendSubscription);
adminRouter.get("/inbox/conversations", adminInboxController.listConversations);
adminRouter.get("/inbox/conversations/unread-count", adminInboxController.unreadCount);
adminRouter.get("/inbox/conversations/:phone", adminInboxController.getThread);
adminRouter.post("/inbox/conversations/:phone/reply", validate(replySchema), adminInboxController.sendReply);
