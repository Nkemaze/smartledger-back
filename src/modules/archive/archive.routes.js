import { Router } from "express";
import { authMiddleware, requireRoles } from "../../middleware/auth.middleware.js";
import { requireActiveSubscription } from "../../middleware/subscription.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as archiveController from "./archive.controller.js";
import { createDocumentSchema } from "./archive.validation.js";

export const archiveRouter = Router();

archiveRouter.use(authMiddleware, requireActiveSubscription);
archiveRouter.get("/", archiveController.listDocuments);
archiveRouter.post(
  "/",
  requireRoles("OWNER", "ACCOUNTANT"),
  archiveController.receiveUpload,
  archiveController.uploadErrorMiddleware,
  validate(createDocumentSchema),
  archiveController.uploadDocument,
);
archiveRouter.get("/:id/download", archiveController.downloadDocument);
archiveRouter.delete("/:id", requireRoles("OWNER", "ACCOUNTANT"), archiveController.deleteDocument);
