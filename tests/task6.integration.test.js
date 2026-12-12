import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { after, it } from "node:test";
import path from "node:path";
import request from "supertest";
import jwt from "jsonwebtoken";
import { app } from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { computeDailySummary } from "../src/jobs/daily-sales-summary.job.js";
import { uploadsDirectory } from "../src/modules/archive/archive.service.js";
import { readdir, rm } from "node:fs/promises";

const previousEnv = {
  JWT_SECRET: process.env.JWT_SECRET,
  SIGNUP_VERIFICATION_REQUIRED: process.env.SIGNUP_VERIFICATION_REQUIRED,
  WHATSAPP_DEV_LOG: process.env.WHATSAPP_DEV_LOG,
  WHATSAPP_APP_SECRET: process.env.WHATSAPP_APP_SECRET,
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
};
process.env.JWT_SECRET = "task-six-integration-secret-at-least-32-characters";
process.env.SIGNUP_VERIFICATION_REQUIRED = "false";
process.env.WHATSAPP_DEV_LOG = "true";
process.env.WHATSAPP_APP_SECRET = "task-six-webhook-signature-secret";
process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = "local-test-verify-token";
let businessId;
const testBusinessIds = [];
let testUploadName;
let platformAdminId;
let platformInboxMessageId;
let platformReplyId;

function uniquePhone() {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 8).split("").map((char) => String(parseInt(char, 16) % 10)).join("");
  return `+2376${suffix}`;
}

after(async () => {
  for (const cleanupBusinessId of testBusinessIds) {
    await prisma.$transaction(async (tx) => {
      await tx.whatsappMessage.deleteMany({ where: { businessId: cleanupBusinessId } });
      await tx.document.deleteMany({ where: { businessId: cleanupBusinessId } });
      await tx.transactionItem.deleteMany({ where: { transaction: { businessId: cleanupBusinessId } } });
      await tx.transaction.deleteMany({ where: { businessId: cleanupBusinessId } });
      await tx.product.deleteMany({ where: { businessId: cleanupBusinessId } });
      await tx.customer.deleteMany({ where: { businessId: cleanupBusinessId } });
      await tx.supplier.deleteMany({ where: { businessId: cleanupBusinessId } });
      await tx.notification.deleteMany({ where: { businessId: cleanupBusinessId } });
      await tx.taxFiling.deleteMany({ where: { businessId: cleanupBusinessId } });
      await tx.auditLog.deleteMany({ where: { businessId: cleanupBusinessId } });
      await tx.user.deleteMany({ where: { businessId: cleanupBusinessId } });
      await tx.subscription.deleteMany({ where: { businessId: cleanupBusinessId } });
      await tx.business.deleteMany({ where: { id: cleanupBusinessId } });
    });
  }
  if (platformInboxMessageId) await prisma.whatsappMessage.delete({ where: { id: platformInboxMessageId } }).catch(() => {});
  if (platformReplyId) await prisma.whatsappMessage.delete({ where: { id: platformReplyId } }).catch(() => {});
  if (platformAdminId) await prisma.user.delete({ where: { id: platformAdminId } }).catch(() => {});
  if (testUploadName) await rm(path.join(uploadsDirectory, testUploadName), { force: true });
  await prisma.$disconnect();
  for (const [key, value] of Object.entries(previousEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

it("supports private local documents, safe sync, WhatsApp adapter/webhooks, and daily summary ranges", async () => {
  const signup = await request(app)
    .post("/api/auth/signup")
    .send({ businessName: "Task Six Shop", shopType: "grocery", ownerName: "Task Six Owner", phone: uniquePhone(), password: "task-six-test-password" })
    .expect(201);
  businessId = signup.body.data.business.id;
  testBusinessIds.push(businessId);
  const ownerId = signup.body.data.user.id;
  const auth = { Authorization: `Bearer ${signup.body.data.token}` };

  const filesBeforeUpload = new Set(await readdir(uploadsDirectory).catch(() => []));
  const uploadResponse = await request(app)
    .post("/api/archive")
    .set(auth)
    .field("type", "receipt")
    .attach("file", Buffer.from("%PDF-1.7\nLocal test receipt\n"), { filename: "../private receipt.pdf", contentType: "application/pdf" })
    .expect(201);
  const document = uploadResponse.body.data;
  assert.equal(document.fileName, "../private receipt.pdf".split("/").at(-1));
  assert.equal("fileUrl" in document, false);
  const storedFiles = await readdir(uploadsDirectory);
  const newFiles = storedFiles.filter((fileName) => !filesBeforeUpload.has(fileName));
  assert.equal(newFiles.length, 1);
  testUploadName = newFiles[0];
  assert.equal(testUploadName.includes("private"), false);

  const archiveList = await request(app).get("/api/archive").set(auth).expect(200);
  assert.equal(archiveList.body.data.length, 1);
  const downloaded = await request(app).get(document.downloadUrl).set(auth).expect(200);
  assert.match(downloaded.headers["content-type"], /application\/pdf/);
  const otherOwner = (await request(app)
    .post("/api/auth/signup")
    .send({ businessName: "Other Task Six Shop", shopType: "grocery", ownerName: "Other Owner", phone: uniquePhone(), password: "task-six-other-password" })
    .expect(201)).body.data;
  testBusinessIds.push(otherOwner.business.id);
  await request(app).get(document.downloadUrl).set({ Authorization: `Bearer ${otherOwner.token}` }).expect(404);

  const syncProductId = randomUUID();
  const timestamp = new Date(Date.now() + 60_000).toISOString();
  const pushed = await request(app)
    .post("/api/sync/push")
    .set(auth)
    .send({ changes: [{
      id: syncProductId,
      entity: "product",
      action: "create",
      clientUpdatedAt: timestamp,
      data: { name: "Offline Widget", unitPrice: 125, stockQuantity: 4, reorderThreshold: 2 },
    }] })
    .expect(200);
  assert.equal(pushed.body.data.applied, 1);
  const pull = await request(app).get("/api/sync/pull").set(auth).expect(200);
  assert.ok(pull.body.data.products.some((product) => product.id === syncProductId));

  const protectedPayload = await request(app)
    .post("/api/sync/push")
    .set(auth)
    .send({ changes: [{
      id: randomUUID(), entity: "product", action: "create", clientUpdatedAt: timestamp,
      data: { name: "Bad Tenant Mutation", unitPrice: 1, stockQuantity: 1, reorderThreshold: 1, businessId: otherOwner.business.id },
    }] })
    .expect(200);
  assert.equal(protectedPayload.body.data.results[0].status, "invalid_data");

  const stale = await request(app)
    .post("/api/sync/push")
    .set(auth)
    .send({ changes: [{
      id: syncProductId, entity: "product", action: "update", clientUpdatedAt: "2000-01-01T00:00:00.000Z",
      data: { name: "Stale Name" },
    }] })
    .expect(200);
  assert.equal(stale.body.data.results[0].status, "skipped_older_write");
  await request(app)
    .post("/api/sync/push")
    .set(auth)
    .send({ changes: [{ id: syncProductId, entity: "product", action: "delete", data: {}, clientUpdatedAt: new Date().toISOString() }] })
    .expect(200);
  assert.equal(await prisma.product.count({ where: { id: syncProductId, businessId } }), 0);
  assert.equal(await prisma.auditLog.count({ where: { businessId, entityId: syncProductId } }), 2);
  const deletedPull = await request(app).get(`/api/sync/pull?since=${new Date(Date.now() - 60_000).toISOString()}`).set(auth).expect(200);
  assert.ok(deletedPull.body.data.deletions.some((entry) => entry.id === syncProductId && entry.entity === "product"));

  const customer = await request(app)
    .post("/api/customers")
    .set(auth)
    .send({ name: "Webhook Contact", phone: uniquePhone() })
    .expect(201);
  const status = await request(app).get("/api/whatsapp/status").set(auth).expect(200);
  assert.equal(status.body.data.configured, true);
  const sent = await request(app)
    .post("/api/whatsapp/send")
    .set(auth)
    .send({ to: customer.body.data.phone, text: "Local adapter test" })
    .expect(202);
  assert.equal(sent.body.data.status, "accepted_locally");
  assert.match(sent.body.notice, /not delivered/);
  const template = await request(app)
    .post("/api/whatsapp/send")
    .set(auth)
    .send({ to: customer.body.data.phone, templateName: "daily_sales_summary", parameters: ["Demo Shop", "100"] })
    .expect(202);
  assert.equal(template.body.data.messageType, "template");

  await request(app)
    .patch("/api/whatsapp/daily-summary")
    .set(auth)
    .send({ enabled: false })
    .expect(200);
  const preferences = await request(app).get("/api/whatsapp/daily-summary").set(auth).expect(200);
  assert.equal(preferences.body.data.enabled, false);

  const payload = { entry: [{ changes: [{ value: { messages: [{ from: customer.body.data.phone.replace(/\D/g, ""), id: randomUUID(), type: "text", text: { body: "Hello from webhook" } }] } }] }] };
  const rawBody = Buffer.from(JSON.stringify(payload));
  const signature = `sha256=${createHmac("sha256", process.env.WHATSAPP_APP_SECRET).update(rawBody).digest("hex")}`;
  const webhookResponse = await request(app)
    .post("/api/whatsapp/webhook")
    .set("Content-Type", "application/json")
    .set("X-Hub-Signature-256", signature)
    .send(rawBody.toString())
    .expect(200);
  assert.equal(webhookResponse.body.received, true);
  await request(app)
    .post("/api/whatsapp/webhook")
    .set("Content-Type", "application/json")
    .set("X-Hub-Signature-256", "sha256=invalid")
    .send(rawBody.toString())
    .expect(401);
  const inboundRecord = await prisma.whatsappMessage.findFirst({ where: { providerMsgId: payload.entry[0].changes[0].value.messages[0].id } });
  assert.ok(inboundRecord, "signed webhook should persist an inbound message");
  assert.equal(inboundRecord.businessId, businessId, "inbound sender should resolve to the test business");
  assert.equal(inboundRecord.customerId, customer.body.data.id, "inbound sender should resolve to the test customer");
  const messages = await request(app).get("/api/whatsapp/messages").set(auth).expect(200);
  assert.ok(messages.body.data.some((message) => message.text === "Hello from webhook" && message.customerId === customer.body.data.id));
  const conversations = await request(app).get("/api/whatsapp/conversations").set(auth).expect(200);
  assert.ok(conversations.body.data.some((conversation) => conversation.contactPhone === customer.body.data.phone.replace(/\D/g, "")));
  const thread = await request(app)
    .get(`/api/whatsapp/conversations/${customer.body.data.phone.replace(/\D/g, "")}`)
    .set(auth)
    .expect(200);
  assert.ok(thread.body.data.some((message) => message.direction === "INBOUND" && message.status === "read"));
  const reply = await request(app)
    .post(`/api/whatsapp/conversations/${customer.body.data.phone.replace(/\D/g, "")}/reply`)
    .set(auth)
    .send({ text: "Local reply" })
    .expect(202);
  assert.equal(reply.body.data.direction, "OUTBOUND");

  const testDay = new Date("2026-12-12T12:00:00.000Z");
  await prisma.transaction.create({ data: {
    businessId, userId: ownerId, type: "INCOME", category: "Daily Summary Test", amount: 321,
    occurredAt: testDay,
  } });
  const dailySummary = await computeDailySummary(businessId, testDay, "Africa/Douala");
  assert.equal(dailySummary.date, "2026-12-12");
  assert.equal(dailySummary.income, 321);
  assert.equal(dailySummary.transactionCount, 1);

  const manualSummary = await request(app).post("/api/whatsapp/daily-summary/test").set(auth).expect(202);
  assert.equal(manualSummary.body.data.delivery, "local_only");

  const platformAdmin = await prisma.user.create({ data: {
    name: "Task Six Platform Admin", phone: uniquePhone(), passwordHash: "test-only",
    role: "SUPERADMIN", platformAdmin: true,
  } });
  platformAdminId = platformAdmin.id;
  const adminToken = jwt.sign({
    userId: platformAdmin.id, businessId: null, role: "SUPERADMIN", platformAdmin: true,
  }, process.env.JWT_SECRET, { algorithm: "HS256" });
  const platformContact = uniquePhone().replace(/\D/g, "");
  const platformMessage = await prisma.whatsappMessage.create({ data: {
    businessId: null, contactPhone: platformContact, direction: "INBOUND", text: "Platform inquiry", status: "received",
  } });
  platformInboxMessageId = platformMessage.id;
  const inbox = await request(app).get("/api/admin/inbox/conversations").set({ Authorization: `Bearer ${adminToken}` }).expect(200);
  assert.ok(inbox.body.data.some((conversation) => conversation.contactPhone === platformContact));
  const inboxThread = await request(app).get(`/api/admin/inbox/conversations/${platformContact}`).set({ Authorization: `Bearer ${adminToken}` }).expect(200);
  assert.equal(inboxThread.body.data[0].status, "read");
  const inboxReply = await request(app)
    .post(`/api/admin/inbox/conversations/${platformContact}/reply`)
    .set({ Authorization: `Bearer ${adminToken}` })
    .send({ text: "Local admin reply" })
    .expect(202);
  platformReplyId = inboxReply.body.data.id;
  assert.equal(inboxReply.body.data.businessId, null);

  await request(app).delete(`/api/archive/${document.id}`).set(auth).expect(204);
  assert.equal((await readdir(uploadsDirectory)).includes(testUploadName), false);
  await request(app).delete(`/api/customers/${customer.body.data.id}`).set(auth).expect(204);
});
