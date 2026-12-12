import { getBusinessId } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import * as transactionService from "./transactions.service.js";

export const listTransactions = asyncHandler(async (req, res) => {
  const data = await transactionService.listTransactions(getBusinessId(req), req.validated.query);
  return res.json({ success: true, data });
});

export const createTransaction = asyncHandler(async (req, res) => {
  const data = await transactionService.createTransaction(getBusinessId(req), req.user.userId, req.validated.body);
  return res.status(201).json({ success: true, data });
});

export const getTransaction = asyncHandler(async (req, res) => {
  const data = await transactionService.getTransaction(getBusinessId(req), req.params.id);
  return res.json({ success: true, data });
});

export const updateTransaction = asyncHandler(async (req, res) => {
  const data = await transactionService.updateTransaction(getBusinessId(req), req.params.id, req.validated.body);
  return res.json({ success: true, data });
});

export const deleteTransaction = asyncHandler(async (req, res) => {
  await transactionService.deleteTransaction(getBusinessId(req), req.params.id);
  return res.status(204).end();
});
