import { Router } from "express";
import { authMiddleware, requireRoles } from "../../middleware/auth.middleware.js";
import { requireActiveSubscription } from "../../middleware/subscription.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as inventoryController from "./inventory.controller.js";
import { adjustStockSchema, createProductSchema, listProductsSchema, updateProductSchema } from "./inventory.validation.js";

export const inventoryRouter = Router();

inventoryRouter.use(authMiddleware, requireActiveSubscription);
inventoryRouter.get("/", validate(listProductsSchema, "query"), inventoryController.listProducts);
inventoryRouter.post("/", validate(createProductSchema), inventoryController.createProduct);
inventoryRouter.get("/:id", inventoryController.getProduct);
inventoryRouter.patch("/:id", validate(updateProductSchema), inventoryController.updateProduct);
inventoryRouter.patch("/:id/stock", validate(adjustStockSchema), inventoryController.adjustStock);
inventoryRouter.delete("/:id", requireRoles("OWNER", "ACCOUNTANT"), inventoryController.deleteProduct);
