import { Router } from "express";
import { authRouter } from "../modules/auth/auth.routes.js";
import { businessRouter } from "../modules/business/business.routes.js";
import { userRouter } from "../modules/users/user.routes.js";
import { adminRouter } from "../modules/admin/admin.routes.js";
import { inventoryRouter } from "../modules/inventory/inventory.routes.js";
import { customerRouter } from "../modules/customers/customers.routes.js";
import { supplierRouter } from "../modules/suppliers/suppliers.routes.js";
import { transactionRouter } from "../modules/transactions/transactions.routes.js";
import { taxRouter } from "../modules/tax/tax.routes.js";
import { reportsRouter } from "../modules/reports/reports.routes.js";
import { notificationsRouter } from "../modules/notifications/notifications.routes.js";
import { subscriptionsRouter } from "../modules/subscriptions/subscriptions.routes.js";
import { advisorRouter } from "../modules/advisor/advisor.routes.js";
import { archiveRouter } from "../modules/archive/archive.routes.js";
import { syncRouter } from "../modules/sync/sync.routes.js";
import { whatsappRouter } from "../modules/whatsapp/whatsapp.routes.js";

export const apiRouter = Router();

apiRouter.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

apiRouter.use("/auth", authRouter);
apiRouter.use("/business", businessRouter);
apiRouter.use("/staff", userRouter);
apiRouter.use("/admin", adminRouter);
apiRouter.use("/inventory", inventoryRouter);
apiRouter.use("/customers", customerRouter);
apiRouter.use("/suppliers", supplierRouter);
apiRouter.use("/transactions", transactionRouter);
apiRouter.use("/tax", taxRouter);
apiRouter.use("/reports", reportsRouter);
apiRouter.use("/notifications", notificationsRouter);
apiRouter.use("/subscriptions", subscriptionsRouter);
apiRouter.use("/advisor", advisorRouter);
apiRouter.use("/archive", archiveRouter);
apiRouter.use("/sync", syncRouter);
apiRouter.use("/whatsapp", whatsappRouter);
