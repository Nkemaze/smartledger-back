import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, it } from "node:test";
import request from "supertest";
import { app } from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

const previousJwtSecret = process.env.JWT_SECRET;
const previousVerificationSetting = process.env.SIGNUP_VERIFICATION_REQUIRED;
process.env.JWT_SECRET = "task-four-test-secret-with-at-least-32-characters";
process.env.SIGNUP_VERIFICATION_REQUIRED = "false";
let createdBusinessId;

function uniquePhone() {
  return `+2376${randomUUID().replaceAll("-", "").slice(0, 8)}`;
}

after(async () => {
  if (createdBusinessId) {
    await prisma.$transaction(async (tx) => {
      await tx.document.deleteMany({ where: { businessId: createdBusinessId } });
      await tx.transactionItem.deleteMany({ where: { transaction: { businessId: createdBusinessId } } });
      await tx.transaction.deleteMany({ where: { businessId: createdBusinessId } });
      await tx.product.deleteMany({ where: { businessId: createdBusinessId } });
      await tx.customer.deleteMany({ where: { businessId: createdBusinessId } });
      await tx.supplier.deleteMany({ where: { businessId: createdBusinessId } });
      await tx.notification.deleteMany({ where: { businessId: createdBusinessId } });
      await tx.taxFiling.deleteMany({ where: { businessId: createdBusinessId } });
      await tx.auditLog.deleteMany({ where: { businessId: createdBusinessId } });
      await tx.user.deleteMany({ where: { businessId: createdBusinessId } });
      await tx.subscription.deleteMany({ where: { businessId: createdBusinessId } });
      await tx.business.deleteMany({ where: { id: createdBusinessId } });
    });
  }
  await prisma.$disconnect();
  if (previousJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousJwtSecret;
  if (previousVerificationSetting === undefined) delete process.env.SIGNUP_VERIFICATION_REQUIRED;
  else process.env.SIGNUP_VERIFICATION_REQUIRED = previousVerificationSetting;
});

it("supports scoped inventory, CRM, and atomic transaction stock workflows", async () => {
  const signup = await request(app)
    .post("/api/auth/signup")
    .send({
      businessName: "Task Four Integration Shop",
      shopType: "grocery",
      ownerName: "Task Four Owner",
      phone: uniquePhone(),
      password: "task-four-integration-password",
    })
    .expect(201);

  const { token, business } = signup.body.data;
  createdBusinessId = business.id;
  const auth = { Authorization: `Bearer ${token}` };

  const productResponse = await request(app)
    .post("/api/inventory")
    .set(auth)
    .send({ name: "Task Four Rice", sku: `RICE-${randomUUID()}`, category: "Food", unitPrice: 10, stockQuantity: 8, reorderThreshold: 3 })
    .expect(201);
  const product = productResponse.body.data;

  const customerResponse = await request(app)
    .post("/api/customers")
    .set(auth)
    .send({ name: "Task Four Customer", phone: uniquePhone(), balance: 0 })
    .expect(201);
  const customer = customerResponse.body.data;

  const supplierResponse = await request(app)
    .post("/api/suppliers")
    .set(auth)
    .send({ name: "Task Four Supplier", email: `supplier-${randomUUID()}@example.test`, balance: 0 })
    .expect(201);
  const supplier = supplierResponse.body.data;

  const productList = await request(app).get("/api/inventory?page=1&limit=5").set(auth).expect(200);
  assert.equal(productList.body.data.pagination.total, 1);
  const customerList = await request(app).get("/api/customers?search=Task%20Four").set(auth).expect(200);
  assert.equal(customerList.body.data.pagination.total, 1);
  const supplierList = await request(app).get("/api/suppliers?search=Task%20Four").set(auth).expect(200);
  assert.equal(supplierList.body.data.pagination.total, 1);

  const updatedCustomer = await request(app)
    .patch(`/api/customers/${customer.id}`)
    .set(auth)
    .send({ address: "Test Street" })
    .expect(200);
  assert.equal(updatedCustomer.body.data.address, "Test Street");
  const updatedSupplier = await request(app)
    .patch(`/api/suppliers/${supplier.id}`)
    .set(auth)
    .send({ phone: "+237600000111" })
    .expect(200);
  assert.equal(updatedSupplier.body.data.phone, "+237600000111");

  const duplicateLineOversell = await request(app)
    .post("/api/transactions")
    .set(auth)
    .send({
      type: "INCOME",
      category: "Sales",
      amount: 100,
      customerId: customer.id,
      items: [
        { productId: product.id, quantity: 5 },
        { productId: product.id, quantity: 5 },
      ],
    })
    .expect(409);
  assert.equal(duplicateLineOversell.body.error.code, "INSUFFICIENT_STOCK");

  const salePayload = {
    type: "INCOME",
    category: "Sales",
    amount: 50,
    customerId: customer.id,
    vatRate: 7.5,
    items: [{ productId: product.id, quantity: 5 }],
  };
  const concurrentSales = await Promise.all([
    request(app).post("/api/transactions").set(auth).send(salePayload),
    request(app).post("/api/transactions").set(auth).send(salePayload),
  ]);
  assert.deepEqual(concurrentSales.map((response) => response.status).sort(), [201, 409]);
  const sale = concurrentSales.find((response) => response.status === 201).body.data;
  assert.equal(Number(sale.vatAmount), 3.75);
  assert.equal(sale.items.length, 1);

  const afterSale = await request(app).get(`/api/inventory/${product.id}`).set(auth).expect(200);
  assert.equal(afterSale.body.data.stockQuantity, 3);
  const lowStock = await request(app).get("/api/inventory?lowStock=true").set(auth).expect(200);
  assert.equal(lowStock.body.data.pagination.total, 1);

  const oversell = await request(app)
    .patch(`/api/inventory/${product.id}/stock`)
    .set(auth)
    .send({ quantity: -4, reason: "should not be accepted" })
    .expect(409);
  assert.equal(oversell.body.error.code, "INSUFFICIENT_STOCK");

  await request(app).delete(`/api/inventory/${product.id}`).set(auth).expect(409);

  const adjustment = await request(app)
    .patch(`/api/inventory/${product.id}/stock`)
    .set(auth)
    .send({ quantity: 4, reason: "Counted stock during test" })
    .expect(200);
  assert.equal(adjustment.body.data.stockQuantity, 7);
  const stockAudit = await prisma.auditLog.findFirst({ where: { businessId: createdBusinessId, entityId: product.id } });
  assert.equal(stockAudit.changes.quantityDelta, 4);
  assert.equal(stockAudit.changes.reason, "Counted stock during test");

  const transactionDetail = await request(app).get(`/api/transactions/${sale.id}`).set(auth).expect(200);
  assert.equal(transactionDetail.body.data.customer.id, customer.id);
  const transactionList = await request(app).get("/api/transactions?type=INCOME&page=1&limit=10").set(auth).expect(200);
  assert.equal(transactionList.body.data.pagination.total, 1);

  const updatedSale = await request(app)
    .patch(`/api/transactions/${sale.id}`)
    .set(auth)
    .send({ amount: 60 })
    .expect(200);
  assert.equal(Number(updatedSale.body.data.vatAmount), 4.5);

  await request(app).delete(`/api/transactions/${sale.id}`).set(auth).expect(204);
  const afterDelete = await request(app).get(`/api/inventory/${product.id}`).set(auth).expect(200);
  assert.equal(afterDelete.body.data.stockQuantity, 12);

  const expense = await request(app)
    .post("/api/transactions")
    .set(auth)
    .send({ type: "EXPENSE", category: "Utilities", amount: 20, vatRate: 7.5 })
    .expect(201);
  assert.equal(Number(expense.body.data.vatAmount), 1.5);
  await request(app).delete(`/api/transactions/${expense.body.data.id}`).set(auth).expect(204);

  const invalidExpenseItems = await request(app)
    .post("/api/transactions")
    .set(auth)
    .send({ type: "EXPENSE", category: "Inventory", amount: 20, items: [{ productId: product.id, quantity: 1 }] })
    .expect(400);
  assert.equal(invalidExpenseItems.body.error.code, "VALIDATION_ERROR");

  await request(app).delete(`/api/customers/${customer.id}`).set(auth).expect(204);
  await request(app).delete(`/api/suppliers/${supplier.id}`).set(auth).expect(204);
  await request(app).delete(`/api/inventory/${product.id}`).set(auth).expect(204);
});
