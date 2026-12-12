import { getBusinessId } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import * as supplierService from "./suppliers.service.js";

export const listSuppliers = asyncHandler(async (req, res) => {
  const data = await supplierService.listSuppliers(getBusinessId(req), req.validated.query);
  return res.json({ success: true, data });
});

export const createSupplier = asyncHandler(async (req, res) => {
  const data = await supplierService.createSupplier(getBusinessId(req), req.validated.body);
  return res.status(201).json({ success: true, data });
});

export const getSupplier = asyncHandler(async (req, res) => {
  const data = await supplierService.getSupplier(getBusinessId(req), req.params.id);
  return res.json({ success: true, data });
});

export const updateSupplier = asyncHandler(async (req, res) => {
  const data = await supplierService.updateSupplier(getBusinessId(req), req.params.id, req.validated.body);
  return res.json({ success: true, data });
});

export const deleteSupplier = asyncHandler(async (req, res) => {
  await supplierService.deleteSupplier(getBusinessId(req), req.params.id);
  return res.status(204).end();
});
