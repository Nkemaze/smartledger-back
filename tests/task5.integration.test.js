import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, it } from "node:test";
import request from "supertest";
import { app } from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

const previousJwtSecret = process.env.JWT_SECRET;
const previousVerificationSetting = process.env.SIGNUP_VERIFICATION_REQUIRED;
process.env.JWT_SECRET = "task-five-integration-secret-at-least-32-characters";
process.env.SIGNUP_VERIFICATION_REQUIRED = "false";
let businessId;

function uniquePhone() {
  return `+2376${randomUUID().replaceAll("-", "").slice(0, 8)}`;
}

after(async () => {
  if (businessId) {
    await prisma.$transaction(async (tx) => {
      await tx.document.deleteMany({ where: { businessId } });
      await tx.transactionItem.deleteMany({ where: { transaction: { businessId } } });
      await tx.transaction.deleteMany({ where: { businessId } });
      await tx.product.deleteMany({ where: { businessId } });
      await tx.customer.deleteMany({ where: { businessId } });
      await tx.supplier.deleteMany({ where: { businessId } });
      await tx.notification.deleteMany({ where: { businessId } });
      await tx.taxFiling.deleteMany({ where: { businessId } });
      await tx.auditLog.deleteMany({ where: { businessId } });
      await tx.user.deleteMany({ where: { businessId } });
      await tx.subscription.deleteMany({ where: { businessId } });
      await tx.business.deleteMany({ where: { id: businessId } });
    });
  }
  await prisma.$disconnect();
  if (previousJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousJwtSecret;
  if (previousVerificationSetting === undefined) delete process.env.SIGNUP_VERIFICATION_REQUIRED;
  else process.env.SIGNUP_VERIFICATION_REQUIRED = previousVerificationSetting;
});

it("covers tax, reports, notification lifecycle, subscriptions, and offline advisor insights", async () => {
  const signup = await request(app)
    .post("/api/auth/signup")
    .send({ businessName: "Task Five Shop", shopType: "grocery", ownerName: "Task Five Owner", phone: uniquePhone(), password: "task-five-test-password" })
    .expect(201);
  businessId = signup.body.data.business.id;
  const auth = { Authorization: `Bearer ${signup.body.data.token}` };

  const product = (await request(app)
    .post("/api/inventory")
    .set(auth)
    .send({ name: "Task Five Stock", unitPrice: 40, stockQuantity: 10, reorderThreshold: 5 })
    .expect(201)).body.data;
  const customer = (await request(app)
    .post("/api/customers")
    .set(auth)
    .send({ name: "Task Five Debtor", balance: 100 })
    .expect(201)).body.data;
  const supplier = (await request(app)
    .post("/api/suppliers")
    .set(auth)
    .send({ name: "Task Five Payable", balance: 50 })
    .expect(201)).body.data;

  const now = new Date();
  const currentPeriod = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const priorMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15, 12));
  const sale = (await request(app)
    .post("/api/transactions")
    .set(auth)
    .send({ type: "INCOME", category: "Sales", amount: 200, vatRate: 7.5, customerId: customer.id, occurredAt: priorMonthDate.toISOString(), items: [{ productId: product.id, quantity: 2 }] })
    .expect(201)).body.data;
  const expense = (await request(app)
    .post("/api/transactions")
    .set(auth)
    .send({ type: "EXPENSE", category: "Utilities", amount: 80, vatAmount: 6, occurredAt: priorMonthDate.toISOString() })
    .expect(201)).body.data;

  const filing = (await request(app)
    .post("/api/tax/filings")
    .set(auth)
    .send({ period: currentPeriod })
    .expect(201)).body.data;
  assert.equal(Number(filing.vatCollected), 0);
  const duplicateFiling = await request(app)
    .post("/api/tax/filings")
    .set(auth)
    .send({ period: currentPeriod })
    .expect(409);
  assert.equal(duplicateFiling.body.error.code, "FILING_EXISTS");

  const vatSummary = await request(app).get("/api/tax").set(auth).expect(200);
  assert.equal(Number(vatSummary.body.data.vatCollected), Number(sale.vatAmount));
  assert.equal(Number(vatSummary.body.data.vatPaid), 6);
  const ledger = await request(app).get(`/api/tax/vat-ledger?period=${currentPeriod}`).set(auth).expect(200);
  assert.equal(ledger.body.data.length, 0);
  const previousPeriod = `${priorMonthDate.getUTCFullYear()}-${String(priorMonthDate.getUTCMonth() + 1).padStart(2, "0")}`;
  const priorLedger = await request(app).get(`/api/tax/vat-ledger?period=${previousPeriod}`).set(auth).expect(200);
  assert.equal(priorLedger.body.data.length, 2);

  const submitted = await request(app)
    .patch(`/api/tax/filings/${filing.id}`)
    .set(auth)
    .send({ status: "SUBMITTED" })
    .expect(200);
  assert.ok(submitted.body.data.submittedAt);
  const paid = await request(app)
    .patch(`/api/tax/filings/${filing.id}`)
    .set(auth)
    .send({ status: "PAID" })
    .expect(200);
  assert.equal(paid.body.data.status, "PAID");
  await request(app)
    .patch(`/api/tax/filings/${filing.id}`)
    .set(auth)
    .send({ status: "DRAFT" })
    .expect(409);

  const pnl = await request(app).get(`/api/reports/pnl?from=${priorMonthDate.toISOString()}`).set(auth).expect(200);
  assert.equal(pnl.body.data.revenue, 200);
  assert.equal(pnl.body.data.totalExpenses, 80);
  const balanceSheet = await request(app).get("/api/reports/balance-sheet").set(auth).expect(200);
  assert.equal(balanceSheet.body.data.assets.receivables, 100);
  assert.equal(balanceSheet.body.data.liabilities.payables, 50);
  const dashboard = await request(app).get("/api/reports/dashboard").set(auth).expect(200);
  assert.equal(dashboard.body.data.inventory.products, 1);
  const csv = await request(app).get("/api/reports/export").set(auth).expect(200);
  assert.match(csv.headers["content-type"], /text\/csv/);
  assert.match(csv.text, new RegExp(sale.id));
  assert.match(csv.text, new RegExp(expense.id));

  const createdNotification = await prisma.notification.create({
    data: { businessId, type: "tax_deadline", message: "Test tax reminder", channel: "in_app" },
  });
  const unread = await request(app).get("/api/notifications/unread-count").set(auth).expect(200);
  assert.equal(unread.body.data.count, 1);
  const notifications = await request(app).get("/api/notifications?unread=true").set(auth).expect(200);
  assert.equal(notifications.body.data.pagination.total, 1);
  await request(app).patch(`/api/notifications/${createdNotification.id}/read`).set(auth).expect(200);
  assert.equal((await request(app).get("/api/notifications/unread-count").set(auth).expect(200)).body.data.count, 0);

  const plans = await request(app).get("/api/subscriptions/plans").set(auth).expect(200);
  assert.equal(plans.body.data.length, 4);
  const trial = await request(app).get("/api/subscriptions").set(auth).expect(200);
  assert.equal(trial.body.data.status, "TRIALING");
  const paidPlan = await request(app)
    .post("/api/subscriptions/select-plan")
    .set(auth)
    .send({ plan: "BASIC", billingCycle: "monthly" })
    .expect(200);
  assert.equal(paidPlan.body.data.status, "ACTIVE");
  assert.match(paidPlan.body.notice, /does not collect payment/);

  const insights = await request(app).get("/api/advisor/insights").set(auth).expect(200);
  assert.ok(Array.isArray(insights.body.data.insights));
  const chat = await request(app)
    .post("/api/advisor/chat")
    .set(auth)
    .send({ message: "How is this business doing?", history: [] })
    .expect(200);
  assert.equal(chat.body.data.source, "offline");
  assert.match(chat.body.data.reply, /Revenue:/);

  await request(app).delete(`/api/transactions/${sale.id}`).set(auth).expect(204);
  await request(app).delete(`/api/transactions/${expense.id}`).set(auth).expect(204);
  await request(app).delete(`/api/customers/${customer.id}`).set(auth).expect(204);
  await request(app).delete(`/api/suppliers/${supplier.id}`).set(auth).expect(204);
  await request(app).delete(`/api/inventory/${product.id}`).set(auth).expect(204);
});
