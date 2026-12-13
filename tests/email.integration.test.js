import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { after, it } from "node:test";
import request from "supertest";
import { app } from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

const previousJwtSecret = process.env.JWT_SECRET;
const previousVerificationSetting = process.env.SIGNUP_VERIFICATION_REQUIRED;
const previousSmtpEnv = Object.fromEntries(["SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASSWORD", "EMAIL_FROM"].map((key) => [key, process.env[key]]));
process.env.JWT_SECRET = "nodemailer-test-secret-with-at-least-32-characters";
process.env.SIGNUP_VERIFICATION_REQUIRED = "true";
const createdBusinessIds = [];

function uniquePhone() {
  const digits = randomUUID().replaceAll("-", "").slice(0, 8).split("").map((char) => String(parseInt(char, 16) % 10)).join("");
  return `+2376${digits}`;
}

after(async () => {
  for (const businessId of createdBusinessIds) {
    await prisma.$transaction(async (tx) => {
      await tx.user.deleteMany({ where: { businessId } });
      await tx.subscription.deleteMany({ where: { businessId } });
      await tx.business.delete({ where: { id: businessId } });
    });
  }
  await prisma.$disconnect();
  if (previousJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousJwtSecret;
  if (previousVerificationSetting === undefined) delete process.env.SIGNUP_VERIFICATION_REQUIRED;
  else process.env.SIGNUP_VERIFICATION_REQUIRED = previousVerificationSetting;
  for (const [key, value] of Object.entries(previousSmtpEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

it("sends signup verification emails through Nodemailer over configured SMTP", async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  let capturedMessage = "";
  const smtpServer = createServer((socket) => {
    socket.write("220 localhost ESMTP ready\r\n");
    let buffer = "";
    let readingData = false;
    socket.on("data", (chunk) => {
      buffer += chunk.toString();
      while (buffer.length) {
        if (readingData) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end < 0) return;
          capturedMessage += buffer.slice(0, end);
          buffer = buffer.slice(end + 5);
          readingData = false;
          socket.write("250 message accepted\r\n");
          continue;
        }
        const end = buffer.indexOf("\r\n");
        if (end < 0) return;
        const command = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (/^EHLO /i.test(command) || /^HELO /i.test(command)) socket.write("250-localhost\r\n250 SIZE 10485760\r\n");
        else if (/^MAIL FROM:/i.test(command) || /^RCPT TO:/i.test(command)) socket.write("250 accepted\r\n");
        else if (/^DATA$/i.test(command)) { readingData = true; socket.write("354 end with <CRLF>.<CRLF>\r\n"); }
        else if (/^QUIT$/i.test(command)) { socket.write("221 bye\r\n"); socket.end(); }
        else socket.write("250 ok\r\n");
      }
    });
  });
  await new Promise((resolve) => smtpServer.listen(0, "127.0.0.1", resolve));
  const { port } = smtpServer.address();
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(port);
  process.env.SMTP_SECURE = "false";
  process.env.SMTP_USER = "";
  process.env.SMTP_PASSWORD = "";
  process.env.EMAIL_FROM = "SmartLedger Test <verify@example.test>";

  try {
    const email = `smtp-${randomUUID()}@example.test`;
    const requested = await request(app)
      .post("/api/auth/verification/request")
      .send({ method: "email", destination: email })
      .expect(200);
    assert.equal(requested.body.data.delivery, "email");
    assert.ok(capturedMessage.includes(email));
    const code = capturedMessage.match(/\b(\d{6})\b/)?.[1];
    assert.ok(code, "email should contain a six-digit verification code");

    const signup = await request(app)
      .post("/api/auth/signup")
      .send({
        businessName: "SMTP Integration Shop",
        shopType: "grocery",
        ownerName: "SMTP Test Owner",
        phone: uniquePhone(),
        email,
        password: "smtp-integration-test-password",
        verificationMethod: "email",
        verificationCode: code,
      })
      .expect(201);
    createdBusinessIds.push(signup.body.data.business.id);
    assert.equal(signup.body.data.user.emailVerified, true);
  } finally {
    await new Promise((resolve, reject) => smtpServer.close((error) => error ? reject(error) : resolve()));
  }

  process.env.SMTP_HOST = "";
  process.env.EMAIL_FROM = "";
  process.env.NODE_ENV = "production";
  try {
    const unavailable = await request(app)
      .post("/api/auth/verification/request")
      .send({ method: "email", destination: `unconfigured-${randomUUID()}@example.test` })
      .expect(503);
    assert.equal(unavailable.body.error.code, "EMAIL_NOT_CONFIGURED");
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});

it("records signed email bounce webhooks and rejects invalid signatures", async () => {
  process.env.EMAIL_BOUNCE_WEBHOOK_SECRET = "email-bounce-test-secret";
  const recipient = `bounce-${randomUUID()}@example.test`;
  const outbox = await prisma.emailOutbox.create({
    data: {
      to: recipient,
      subject: "Bounce test",
      text: "Bounce test",
      html: "<p>Bounce test</p>",
      status: "SENT",
      providerMessageId: `provider-${randomUUID()}`,
    },
  });

  const payload = {
    recipient,
    providerMessageId: outbox.providerMessageId,
    status: "BOUNCED",
    reason: "Mailbox does not exist",
  };
  const body = JSON.stringify(payload);
  const signature = createHmac("sha256", process.env.EMAIL_BOUNCE_WEBHOOK_SECRET).update(body).digest("hex");

  await request(app)
    .post("/api/auth/email/bounces")
    .set("x-email-signature", `sha256=${signature}`)
    .send(payload)
    .expect(200);

  const bounced = await prisma.emailOutbox.findUnique({ where: { id: outbox.id } });
  assert.equal(bounced.status, "BOUNCED");
  assert.equal(bounced.lastError, "EMAIL_BOUNCED");

  await request(app)
    .post("/api/auth/email/bounces")
    .set("x-email-signature", "sha256=invalid")
    .send(payload)
    .expect(401);

  await prisma.emailBounce.deleteMany({ where: { recipient } });
  await prisma.emailOutbox.delete({ where: { id: outbox.id } });
  delete process.env.EMAIL_BOUNCE_WEBHOOK_SECRET;
});
