import { Router } from "express";
import { authMiddleware, requireRoles } from "../../middleware/auth.middleware.js";
import { requireActiveSubscription } from "../../middleware/subscription.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as reportsController from "./reports.controller.js";
import { reportRangeSchema } from "./reports.validation.js";

export const reportsRouter = Router();

reportsRouter.use(authMiddleware, requireActiveSubscription);
reportsRouter.get("/dashboard", reportsController.getDashboard);
reportsRouter.get("/pnl", requireRoles("OWNER", "ACCOUNTANT"), validate(reportRangeSchema, "query"), reportsController.getPnl);
reportsRouter.get("/balance-sheet", requireRoles("OWNER", "ACCOUNTANT"), reportsController.getBalanceSheet);
reportsRouter.get("/export", requireRoles("OWNER", "ACCOUNTANT"), reportsController.exportTransactions);
