import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { z } from "zod";
import { app } from "../src/app.js";
import { authMiddleware, getBusinessId, requireRoles } from "../src/middleware/auth.middleware.js";
import { errorMiddleware } from "../src/middleware/error.middleware.js";
import { notFoundMiddleware } from "../src/middleware/not-found.middleware.js";
import { validate } from "../src/middleware/validate.middleware.js";
import { HttpError } from "../src/utils/http-error.js";
import { parseListQuery, parsePagination } from "../src/utils/pagination.js";
import { asyncHandler } from "../src/utils/async-handler.js";
import { prisma } from "../src/config/prisma.js";

const originalJwtSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = "test-secret-with-at-least-32-characters";

after(() => {
  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
});

function createValidationApp() {
  const testApp = express();
  testApp.use(express.json());
  testApp.post(
    "/validate",
    validate(z.object({ label: z.string().min(2) })),
    (req, res) => res.json({ validated: req.validated.body }),
  );
  testApp.get("/async-error", asyncHandler(async () => {
    throw new HttpError(409, "TEST_CONFLICT", "Expected test conflict.");
  }));
  testApp.use(notFoundMiddleware);
  testApp.use(errorMiddleware);
  return testApp;
}

function createAuthApp() {
  const testApp = express();
  testApp.get("/private", authMiddleware, requireRoles("ACCOUNTANT"), (req, res) => {
    res.json({ businessId: getBusinessId(req), role: req.user.role });
  });
  testApp.use(notFoundMiddleware);
  testApp.use(errorMiddleware);
  return testApp;
}

describe("shared API foundations", () => {
  it("preserves the root health endpoint and adds /api/health", async () => {
    const rootHealth = await request(app).get("/health").expect(200);
    assert.deepEqual(rootHealth.body, { status: "ok" });
    assert.match(rootHealth.headers["x-request-id"], /^[0-9a-f-]{36}$/i);

    const apiHealth = await request(app).get("/api/health").expect(200);
    assert.deepEqual(apiHealth.body, { status: "ok" });
  });

  it("returns a consistent 404 error for unknown routes", async () => {
    const response = await request(app).get("/api/does-not-exist").expect(404);
    assert.equal(response.body.success, false);
    assert.equal(response.body.error.code, "NOT_FOUND");
    assert.ok(response.body.requestId);
  });

  it("returns a consistent error for malformed JSON", async () => {
    const response = await request(createValidationApp())
      .post("/validate")
      .set("Content-Type", "application/json")
      .send("{" )
      .expect(400);
    assert.equal(response.body.error.code, "INVALID_JSON");
  });

  it("validates request bodies and returns structured validation details", async () => {
    const response = await request(createValidationApp())
      .post("/validate")
      .send({ label: "" })
      .expect(400);
    assert.equal(response.body.error.code, "VALIDATION_ERROR");
    assert.equal(response.body.error.details[0].path, "label");
  });

  it("wraps async Express 4 handlers and preserves application errors", async () => {
    const response = await request(createValidationApp()).get("/async-error").expect(409);
    assert.equal(response.body.error.code, "TEST_CONFLICT");
  });

  it("requires a valid JWT and enforces allowed roles", async () => {
    const authApp = createAuthApp();
    await request(authApp).get("/private").expect(401);
    const business = await prisma.business.create({ data: { name: "Auth Middleware Test", shopType: "test" } });
    const users = [];
    try {
      for (const role of ["CASHIER", "ACCOUNTANT", "OWNER"]) {
        users.push(await prisma.user.create({ data: {
          businessId: business.id,
          name: `${role} Test`,
          phone: `+test-${randomUUID()}`,
          passwordHash: "test-only",
          role,
        } }));
      }

      const cashierToken = jwt.sign({ userId: users[0].id, businessId: business.id, role: "OWNER" }, process.env.JWT_SECRET, { algorithm: "HS256" });
      await request(authApp).get("/private").set("Authorization", `Bearer ${cashierToken}`).expect(403);

      const accountantToken = jwt.sign({ sub: users[1].id, businessId: "stale-business-claim", role: "CASHIER" }, process.env.JWT_SECRET, { algorithm: "HS256" });
      const allowed = await request(authApp).get("/private").set("Authorization", `Bearer ${accountantToken}`).expect(200);
      assert.deepEqual(allowed.body, { businessId: business.id, role: "ACCOUNTANT" });

      const ownerToken = jwt.sign({ userId: users[2].id, businessId: business.id, role: "OWNER" }, process.env.JWT_SECRET, { algorithm: "HS256" });
      await request(authApp).get("/private").set("Authorization", `Bearer ${ownerToken}`).expect(200);

      await prisma.user.update({ where: { id: users[1].id }, data: { isActive: false } });
      await request(authApp).get("/private").set("Authorization", `Bearer ${accountantToken}`).expect(401);

      const invalid = await request(authApp).get("/private").set("Authorization", "Bearer not-a-token").expect(401);
      assert.equal(invalid.body.error.code, "UNAUTHORIZED");
    } finally {
      await prisma.user.deleteMany({ where: { businessId: business.id } });
      await prisma.business.delete({ where: { id: business.id } });
    }
  });

  it("parses bounded pagination parameters", () => {
    assert.deepEqual(parsePagination({ page: "3", limit: "25" }), {
      page: 3,
      limit: 25,
      skip: 50,
      take: 25,
    });
    assert.deepEqual(parsePagination({}), { page: 1, limit: 20, skip: 0, take: 20 });
    assert.throws(() => parsePagination({ page: "0" }), HttpError);
    assert.throws(() => parsePagination({ limit: "101" }), HttpError);
  });

  it("parses search and only explicitly allowed filters", () => {
    assert.deepEqual(parseListQuery({ page: "2", search: "  rice ", category: "food", ignored: "x" }, {
      filterKeys: ["category"],
    }), {
      page: 2,
      limit: 20,
      skip: 20,
      take: 20,
      search: "rice",
      filters: { category: "food" },
    });
    assert.throws(() => parseListQuery({ category: ["food", "other"] }, { filterKeys: ["category"] }), HttpError);
  });
});
