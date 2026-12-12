import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware.js";
import { requireActiveSubscription } from "../../middleware/subscription.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as customerController from "./customers.controller.js";
import { createCustomerSchema, listCustomersSchema, updateCustomerSchema } from "./customers.validation.js";

export const customerRouter = Router();

customerRouter.use(authMiddleware, requireActiveSubscription);
customerRouter.get("/", validate(listCustomersSchema, "query"), customerController.listCustomers);
customerRouter.post("/", validate(createCustomerSchema), customerController.createCustomer);
customerRouter.get("/:id", customerController.getCustomer);
customerRouter.patch("/:id", validate(updateCustomerSchema), customerController.updateCustomer);
customerRouter.delete("/:id", customerController.deleteCustomer);
