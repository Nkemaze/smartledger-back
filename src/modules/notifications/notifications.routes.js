import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as notificationsController from "./notifications.controller.js";
import { listNotificationsSchema } from "./notifications.validation.js";

export const notificationsRouter = Router();

notificationsRouter.use(authMiddleware);
notificationsRouter.get("/", validate(listNotificationsSchema, "query"), notificationsController.listNotifications);
notificationsRouter.get("/unread-count", notificationsController.unreadCount);
notificationsRouter.patch("/read-all", notificationsController.markAllAsRead);
notificationsRouter.patch("/:id/read", notificationsController.markAsRead);
