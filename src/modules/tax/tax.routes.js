import { Router } from "express";
import { authMiddleware, requireRoles } from "../../middleware/auth.middleware.js";
import { requireActiveSubscription } from "../../middleware/subscription.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as taxController from "./tax.controller.js";
import { createFilingSchema, taxPeriodQuerySchema, updateFilingSchema } from "./tax.validation.js";

export const taxRouter = Router();

taxRouter.use(authMiddleware, requireActiveSubscription);
taxRouter.get("/", taxController.getTaxSummary);
taxRouter.get("/vat-ledger", validate(taxPeriodQuerySchema, "query"), taxController.getVatLedger);
taxRouter.get("/filings", taxController.listFilings);
taxRouter.post("/filings", requireRoles("OWNER", "ACCOUNTANT"), validate(createFilingSchema), taxController.createFiling);
taxRouter.patch("/filings/:id", requireRoles("OWNER", "ACCOUNTANT"), validate(updateFilingSchema), taxController.updateFiling);
