import { Router } from "express";
import { authMiddleware, requireRoles } from "../../middleware/auth.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as businessController from "./business.controller.js";
import { updateBusinessSchema } from "./business.validation.js";

export const businessRouter = Router();

businessRouter.use(authMiddleware);
businessRouter.get("/", businessController.getBusiness);
businessRouter.patch("/", requireRoles("OWNER"), validate(updateBusinessSchema), businessController.updateBusiness);
