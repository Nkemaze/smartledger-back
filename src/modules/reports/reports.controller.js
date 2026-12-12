import { getBusinessId } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import * as reportsService from "./reports.service.js";

export const getDashboard = asyncHandler(async (req, res) => {
  const data = await reportsService.getDashboard(getBusinessId(req));
  return res.json({ success: true, data });
});

export const getPnl = asyncHandler(async (req, res) => {
  const data = await reportsService.getPnl(getBusinessId(req), req.validated.query);
  return res.json({ success: true, data });
});

export const getBalanceSheet = asyncHandler(async (req, res) => {
  const data = await reportsService.getBalanceSheet(getBusinessId(req));
  return res.json({ success: true, data });
});

export const exportTransactions = asyncHandler(async (req, res) => {
  const csv = await reportsService.exportTransactionsCsv(getBusinessId(req));
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="transactions.csv"');
  return res.send(csv);
});
