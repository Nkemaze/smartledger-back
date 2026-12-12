import { Router } from "express";
import { authMiddleware, requireRoles } from "../../middleware/auth.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import * as userController from "./user.controller.js";
import { addStaffSchema, updateStaffRoleSchema, updateStaffSchema } from "./user.validation.js";

export const userRouter = Router();

userRouter.use(authMiddleware, requireRoles("OWNER"));
userRouter.get("/", userController.listStaff);
userRouter.post("/", validate(addStaffSchema), userController.addStaff);
userRouter.get("/:id/performance", userController.getStaffPerformance);
userRouter.patch("/:id/role", validate(updateStaffRoleSchema), userController.updateStaffRole);
userRouter.patch("/:id", validate(updateStaffSchema), userController.updateStaff);
userRouter.delete("/:id", userController.removeStaff);
