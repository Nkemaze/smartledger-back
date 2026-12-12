import { getBusinessId } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import * as customerService from "./customers.service.js";

export const listCustomers = asyncHandler(async (req, res) => {
  const data = await customerService.listCustomers(getBusinessId(req), req.validated.query);
  return res.json({ success: true, data });
});

export const createCustomer = asyncHandler(async (req, res) => {
  const data = await customerService.createCustomer(getBusinessId(req), req.validated.body);
  return res.status(201).json({ success: true, data });
});

export const getCustomer = asyncHandler(async (req, res) => {
  const data = await customerService.getCustomer(getBusinessId(req), req.params.id);
  return res.json({ success: true, data });
});

export const updateCustomer = asyncHandler(async (req, res) => {
  const data = await customerService.updateCustomer(getBusinessId(req), req.params.id, req.validated.body);
  return res.json({ success: true, data });
});

export const deleteCustomer = asyncHandler(async (req, res) => {
  await customerService.deleteCustomer(getBusinessId(req), req.params.id);
  return res.status(204).end();
});
