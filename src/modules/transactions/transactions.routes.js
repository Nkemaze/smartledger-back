import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware.js";
import { requireActiveSubscription } from "../../middleware/subscription.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as transactionController from "./transactions.controller.js";
import { createTransactionSchema, listTransactionsSchema, updateTransactionSchema } from "./transactions.validation.js";

export const transactionRouter = Router();

transactionRouter.use(authMiddleware, requireActiveSubscription);
transactionRouter.get("/", validate(listTransactionsSchema, "query"), transactionController.listTransactions);
transactionRouter.post("/", validate(createTransactionSchema), transactionController.createTransaction);
transactionRouter.get("/:id", transactionController.getTransaction);
transactionRouter.patch("/:id", validate(updateTransactionSchema), transactionController.updateTransaction);
transactionRouter.delete("/:id", transactionController.deleteTransaction);
