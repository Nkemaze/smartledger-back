import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, it } from "node:test";
import jwt from "jsonwebtoken";
import request from "supertest";
import { app } from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

const previousJwtSecret = process.env.JWT_SECRET;
const previousVerificationSetting = process.env.SIGNUP_VERIFICATION_REQUIRED;
process.env.JWT_SECRET = "integration-test-secret-with-at-least-32-characters";
process.env.SIGNUP_VERIFICATION_REQUIRED = "false";
const createdBusinessIds = [];
const createdPlatformAdminIds = [];

function uniquePhone() {
  return `+2376${randomUUID().replaceAll("-", "").slice(0, 8)}`;
}

function signupPayload(phone, overrides = {}) {
  return {
    businessName: "Integration Test Shop",
    shopType: "grocery",
    ownerName: "Test Owner",
    phone,
    password: "integration-test-password",
    ...overrides,
  };
}

after(async () => {
  for (const businessId of createdBusinessIds) {
    if (!businessId) continue;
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
  if (createdPlatformAdminIds.length) {
    await prisma.user.deleteMany({ where: { id: { in: createdPlatformAdminIds } } });
  }
  await prisma.$disconnect();

  if (previousJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousJwtSecret;
  if (previousVerificationSetting === undefined) delete process.env.SIGNUP_VERIFICATION_REQUIRED;
  else process.env.SIGNUP_VERIFICATION_REQUIRED = previousVerificationSetting;
});

it("signs up an owner, starts a trial, logs in, and blocks inactive accounts", async () => {
  const phone = uniquePhone();
  const email = `auth-${randomUUID()}@example.test`;
  const password = "integration-test-password";

  const signupResponse = await request(app)
    .post("/api/auth/signup")
    .send(signupPayload(phone, { email }))
    .expect(201);

  const { token, user, business } = signupResponse.body.data;
  if (business?.id) createdBusinessIds.push(business.id);
  assert.equal(user.role, "OWNER");
  assert.equal(user.phoneVerified, true);
  assert.equal(user.emailVerified, true);
  assert.equal("passwordHash" in user, false);
  assert.equal(business.subscription.plan, "FREE_TRIAL");

  const storedUser = await prisma.user.findUnique({ where: { phone } });
  assert.ok(storedUser.passwordHash);
  assert.notEqual(storedUser.passwordHash, password);
  assert.equal(storedUser.businessId, business.id);

  const decodedToken = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
  assert.equal(decodedToken.userId, user.id);
  assert.equal(decodedToken.role, "OWNER");

  const businessProfile = await request(app)
    .get("/api/business")
    .set("Authorization", `Bearer ${token}`)
    .expect(200);
  assert.equal(businessProfile.body.data.id, business.id);

  const updatedBusiness = await request(app)
    .patch("/api/business")
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "Updated Integration Shop", vatRate: 7.5 })
    .expect(200);
  assert.equal(updatedBusiness.body.data.name, "Updated Integration Shop");

  const staffPhone = uniquePhone();
  const addedStaff = await request(app)
    .post("/api/staff")
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "Test Cashier", phone: staffPhone, password: "staff-password-123", role: "CASHIER", monthlyTarget: 250000 })
    .expect(201);
  const staff = addedStaff.body.data;
  assert.equal(staff.role, "CASHIER");
  assert.equal("passwordHash" in staff, false);

  const cashierLogin = await request(app)
    .post("/api/auth/login")
    .send({ identifier: staffPhone, password: "staff-password-123" })
    .expect(200);
  await request(app)
    .get("/api/business")
    .set("Authorization", `Bearer ${cashierLogin.body.data.token}`)
    .expect(200);
  await request(app)
    .patch("/api/business")
    .set("Authorization", `Bearer ${cashierLogin.body.data.token}`)
    .send({ name: "Unauthorized Business Change" })
    .expect(403);
  await request(app)
    .get("/api/staff")
    .set("Authorization", `Bearer ${cashierLogin.body.data.token}`)
    .expect(403);

  const staffList = await request(app)
    .get("/api/staff")
    .set("Authorization", `Bearer ${token}`)
    .expect(200);
  assert.equal(staffList.body.data.length, 2);

  const staffRole = await request(app)
    .patch(`/api/staff/${staff.id}/role`)
    .set("Authorization", `Bearer ${token}`)
    .send({ role: "ACCOUNTANT" })
    .expect(200);
  assert.equal(staffRole.body.data.role, "ACCOUNTANT");

  const performance = await request(app)
    .get(`/api/staff/${staff.id}/performance`)
    .set("Authorization", `Bearer ${token}`)
    .expect(200);
  assert.equal(performance.body.data.stats.monthlyTarget, 250000);

  await request(app)
    .patch(`/api/staff/${user.id}/role`)
    .set("Authorization", `Bearer ${token}`)
    .send({ role: "CASHIER" })
    .expect(403);

  const removedStaff = await request(app)
    .delete(`/api/staff/${staff.id}`)
    .set("Authorization", `Bearer ${token}`)
    .expect(200);
  assert.equal(removedStaff.body.data.isActive, false);

  const secondBusinessResponse = await request(app)
    .post("/api/auth/signup")
    .send(signupPayload(uniquePhone()))
    .expect(201);
  const secondBusiness = secondBusinessResponse.body.data.business;
  createdBusinessIds.push(secondBusiness.id);
  const crossBusinessAccess = await request(app)
    .get(`/api/staff/${staff.id}/performance`)
    .set("Authorization", `Bearer ${secondBusinessResponse.body.data.token}`)
    .expect(404);
  assert.equal(crossBusinessAccess.body.error.code, "STAFF_NOT_FOUND");

  await request(app)
    .get("/api/admin/stats")
    .set("Authorization", `Bearer ${token}`)
    .expect(403);

  const loginResponse = await request(app)
    .post("/api/auth/login")
    .send({ identifier: email.toUpperCase(), password })
    .expect(200);
  assert.equal(loginResponse.body.data.user.id, user.id);
  assert.equal("passwordHash" in loginResponse.body.data.user, false);

  await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });
  const disabledLogin = await request(app)
    .post("/api/auth/login")
    .send({ identifier: phone, password })
    .expect(401);
  assert.equal(disabledLogin.body.error.code, "INVALID_CREDENTIALS");

  await request(app)
    .post("/api/auth/signup")
    .send(signupPayload(phone))
    .expect(409);
});

it("restricts platform admin routes and serves admin summaries only to superadmins", async () => {
  const admin = await prisma.user.create({
    data: {
      name: "Integration Platform Admin",
      phone: uniquePhone(),
      passwordHash: "not-used-for-this-test",
      role: "SUPERADMIN",
      platformAdmin: true,
      phoneVerified: true,
      emailVerified: true,
    },
  });
  createdPlatformAdminIds.push(admin.id);

  const token = jwt.sign({
    userId: admin.id,
    businessId: null,
    role: "SUPERADMIN",
    platformAdmin: true,
  }, process.env.JWT_SECRET, { algorithm: "HS256" });

  const stats = await request(app)
    .get("/api/admin/stats")
    .set("Authorization", `Bearer ${token}`)
    .expect(200);
  assert.equal(typeof stats.body.data.totalBusinesses, "number");

  const businesses = await request(app)
    .get("/api/admin/businesses?page=1&limit=2")
    .set("Authorization", `Bearer ${token}`)
    .expect(200);
  assert.equal(businesses.body.data.pagination.limit, 2);
  assert.ok(Array.isArray(businesses.body.data.data));

  const businessId = createdBusinessIds[0];
  const businessDetail = await request(app)
    .get(`/api/admin/businesses/${businessId}`)
    .set("Authorization", `Bearer ${token}`)
    .expect(200);
  assert.equal(businessDetail.body.data.id, businessId);

  const users = await request(app)
    .get("/api/admin/users?search=Integration&page=1&limit=5")
    .set("Authorization", `Bearer ${token}`)
    .expect(200);
  assert.ok(users.body.data.data.every((listedUser) => !("passwordHash" in listedUser)));

  const extension = await request(app)
    .patch(`/api/admin/businesses/${businessId}/subscription`)
    .set("Authorization", `Bearer ${token}`)
    .send({ days: 1 })
    .expect(200);
  assert.ok(extension.body.data.trialEndsAt);

  const selfDeactivation = await request(app)
    .patch(`/api/admin/users/${admin.id}/active`)
    .set("Authorization", `Bearer ${token}`)
    .send({ isActive: false })
    .expect(400);
  assert.equal(selfDeactivation.body.error.code, "CANNOT_DISABLE_SELF");
});

it("supports local signup verification through a development console code", async () => {
  process.env.SIGNUP_VERIFICATION_REQUIRED = "true";
  const phone = uniquePhone();
  let capturedLog = "";
  const originalInfo = console.info;
  console.info = (...args) => { capturedLog = args.join(" "); };

  try {
    await request(app)
      .post("/api/auth/verification/request")
      .send({ method: "whatsapp", destination: phone })
      .expect(200);
  } finally {
    console.info = originalInfo;
  }

  const code = capturedLog.match(/(\d{6})$/)?.[1];
  assert.ok(code, "local verification code should be logged by the development stub");

  const response = await request(app)
    .post("/api/auth/signup")
    .send(signupPayload(phone, { verificationMethod: "whatsapp", verificationCode: code }))
    .expect(201);

  const { user, business } = response.body.data;
  if (business?.id) createdBusinessIds.push(business.id);
  assert.equal(user.phoneVerified, true);
  assert.equal(user.emailVerified, false);
});

it("enforces verification resend cooldown and bounded incorrect attempts", async () => {
  process.env.SIGNUP_VERIFICATION_REQUIRED = "true";
  const phone = uniquePhone();
  let capturedLog = "";
  const originalInfo = console.info;
  console.info = (...args) => { capturedLog = args.join(" "); };

  try {
    await request(app)
      .post("/api/auth/verification/request")
      .send({ method: "whatsapp", destination: phone })
      .expect(200);
  } finally {
    console.info = originalInfo;
  }

  const code = capturedLog.match(/(\d{6})$/)?.[1];
  assert.ok(code);

  await request(app)
    .post("/api/auth/verification/request")
    .send({ method: "whatsapp", destination: phone })
    .expect(429);

  const challenge = await prisma.verificationChallenge.findUnique({
    where: { method_destination: { method: "whatsapp", destination: phone } },
  });
  assert.ok(challenge);
  assert.notEqual(challenge.codeHash, code);

  for (let attempt = 0; attempt < 4; attempt += 1) {
    await request(app)
      .post("/api/auth/signup")
      .send(signupPayload(phone, { verificationMethod: "whatsapp", verificationCode: "000000" }))
      .expect(400);
  }

  await request(app)
    .post("/api/auth/signup")
    .send(signupPayload(phone, { verificationMethod: "whatsapp", verificationCode: "000000" }))
    .expect(429);

  await prisma.verificationChallenge.deleteMany({ where: { method: "whatsapp", destination: phone } });
});

it("supports ephemeral development phone OTP request and one-time verification", async () => {
  const phone = uniquePhone();
  let capturedLog = "";
  const originalInfo = console.info;
  console.info = (...args) => { capturedLog = args.join(" "); };
  try {
    await request(app).post("/api/auth/otp/request").send({ phone }).expect(200);
  } finally {
    console.info = originalInfo;
  }
  const code = capturedLog.match(/(\d{6})$/)?.[1];
  assert.ok(code);
  await request(app).post("/api/auth/otp/verify").send({ phone, code }).expect(200);
  await request(app).post("/api/auth/otp/verify").send({ phone, code }).expect(400);
  const channels = await request(app).get("/api/auth/verification/channels").expect(200);
  assert.equal(channels.body.data.localConsoleCode, true);
});

