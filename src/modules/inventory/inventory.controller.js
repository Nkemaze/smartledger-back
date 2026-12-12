import { getBusinessId } from "../../middleware/auth.middleware.js";
import { asyncHandler } from "../../utils/async-handler.js";
import * as inventoryService from "./inventory.service.js";

export const listProducts = asyncHandler(async (req, res) => {
  const data = await inventoryService.listProducts(getBusinessId(req), req.validated.query);
  return res.json({ success: true, data });
});

export const createProduct = asyncHandler(async (req, res) => {
  const data = await inventoryService.createProduct(getBusinessId(req), req.validated.body);
  return res.status(201).json({ success: true, data });
});

export const getProduct = asyncHandler(async (req, res) => {
  const data = await inventoryService.getProduct(getBusinessId(req), req.params.id);
  return res.json({ success: true, data });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const data = await inventoryService.updateProduct(getBusinessId(req), req.params.id, req.validated.body);
  return res.json({ success: true, data });
});

export const adjustStock = asyncHandler(async (req, res) => {
  const data = await inventoryService.adjustStock(getBusinessId(req), req.params.id, req.user.userId, req.validated.body);
  return res.json({ success: true, data });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  await inventoryService.deleteProduct(getBusinessId(req), req.params.id);
  return res.status(204).end();
});
