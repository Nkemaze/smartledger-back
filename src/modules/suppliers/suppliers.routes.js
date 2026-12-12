import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware.js";
import { requireActiveSubscription } from "../../middleware/subscription.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as supplierController from "./suppliers.controller.js";
import { createSupplierSchema, listSuppliersSchema, updateSupplierSchema } from "./suppliers.validation.js";

export const supplierRouter = Router();

supplierRouter.use(authMiddleware, requireActiveSubscription);
supplierRouter.get("/", validate(listSuppliersSchema, "query"), supplierController.listSuppliers);
supplierRouter.post("/", validate(createSupplierSchema), supplierController.createSupplier);
supplierRouter.get("/:id", supplierController.getSupplier);
supplierRouter.patch("/:id", validate(updateSupplierSchema), supplierController.updateSupplier);
supplierRouter.delete("/:id", supplierController.deleteSupplier);
