import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";
import { isEmailConfigured } from "../../services/email.service.js";
import { processEmailOutbox } from "../../jobs/email-outbox.job.js";
import { signupVerificationTemplate } from "../../services/email-template.service.js";

const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 45 * 1000;
const MAX_ATTEMPTS = 5;
const otpEntries = new Map();

function hashCode(code) {
  return createHash("sha256").update(String(code)).digest("hex");
}

function codesEqual(leftHash, rightHash) {
  const left = Buffer.from(String(leftHash), "hex");
  const right = Buffer.from(String(rightHash), "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function requestOtp(phone) {
  if (process.env.NODE_ENV === "production") {
    throw new HttpError(503, "OTP_DELIVERY_UNAVAILABLE", "Configure an SMS or WhatsApp provider before requesting OTPs in production.");
  }
  const code = String(randomInt(100000, 1000000));
  otpEntries.set(phone.trim(), { code: hashCode(code), expiresAt: Date.now() + CODE_TTL_MS, attemptsLeft: MAX_ATTEMPTS });
  console.info("[LOCAL OTP] Development verification code: %s", code);
  return { expiresInSeconds: CODE_TTL_MS / 1000 };
}

export function verifyOtp(phone, code) {
  const key = phone.trim();
  const entry = otpEntries.get(key);
  if (!entry || entry.expiresAt <= Date.now()) {
    otpEntries.delete(key);
    throw new HttpError(400, "OTP_EXPIRED", "OTP expired. Request a new code.");
  }
  if (!codesEqual(entry.code, hashCode(code))) {
    entry.attemptsLeft -= 1;
    if (entry.attemptsLeft <= 0) {
      otpEntries.delete(key);
      throw new HttpError(429, "OTP_ATTEMPTS_EXCEEDED", "Too many incorrect attempts. Request a new code.");
    }
    throw new HttpError(400, "INVALID_OTP", "OTP is incorrect.");
  }
  otpEntries.delete(key);
}

function normalizeDestination(method, destination) {
  return method === "email" ? destination.trim().toLowerCase() : destination.trim();
}

export async function requestSignupVerification(method, destination, requestIp) {
  if (method === "email" && !isEmailConfigured() && process.env.NODE_ENV === "production") {
    throw new HttpError(503, "EMAIL_NOT_CONFIGURED", "Configure SMTP before requesting email verification in production.");
  }
  if (method === "whatsapp" && process.env.NODE_ENV === "production") {
    throw new HttpError(503, "WHATSAPP_NOT_CONFIGURED", "WhatsApp verification delivery is not configured in this JavaScript version.");
  }

  const normalizedDestination = normalizeDestination(method, destination);
  await enforceVerificationAbuse(method, normalizedDestination, requestIp);
  const now = new Date();
  const current = await prisma.verificationChallenge.findUnique({
    where: { method_destination: { method, destination: normalizedDestination } },
  });
  if (current && current.resendAt > now) {
    const seconds = Math.ceil((current.resendAt.getTime() - now.getTime()) / 1000);
    throw new HttpError(429, "VERIFICATION_RATE_LIMITED", `Wait ${seconds} seconds before requesting another code.`);
  }

  const code = String(randomInt(100000, 1000000));
  await prisma.verificationChallenge.upsert({
    where: { method_destination: { method, destination: normalizedDestination } },
    update: {
      codeHash: hashCode(code),
      expiresAt: new Date(now.getTime() + CODE_TTL_MS),
      resendAt: new Date(now.getTime() + RESEND_COOLDOWN_MS),
      attemptsLeft: MAX_ATTEMPTS,
    },
    create: {
      method,
      destination: normalizedDestination,
      codeHash: hashCode(code),
      expiresAt: new Date(now.getTime() + CODE_TTL_MS),
      resendAt: new Date(now.getTime() + RESEND_COOLDOWN_MS),
      attemptsLeft: MAX_ATTEMPTS,
    },
  });

  if (method === "email" && isEmailConfigured()) {
    const template = signupVerificationTemplate(code);
    await prisma.emailOutbox.create({
      data: {
        to: normalizedDestination,
        subject: template.subject,
        text: template.text,
        html: template.html,
      },
    });
    await processEmailOutbox();
    return { delivery: "email", expiresInSeconds: CODE_TTL_MS / 1000 };
  }

  if (process.env.NODE_ENV === "production") {
    throw new HttpError(503, "VERIFICATION_UNAVAILABLE", "No verification delivery provider is configured.");
  }

  console.info("[LOCAL VERIFICATION] Development verification code: %s", code);
  return { delivery: "local-console", expiresInSeconds: CODE_TTL_MS / 1000 };
}

export async function consumeSignupVerification(method, destination, code) {
  const normalizedDestination = normalizeDestination(method, destination);
  const entry = await prisma.verificationChallenge.findUnique({
    where: { method_destination: { method, destination: normalizedDestination } },
  });

  if (!entry || entry.expiresAt <= new Date()) {
    if (entry) {
      await prisma.verificationChallenge.delete({ where: { id: entry.id } });
    }
    throw new HttpError(400, "VERIFICATION_EXPIRED", "Verification code expired. Request a new code.");
  }

  if (!codesEqual(entry.codeHash, hashCode(code))) {
    const attemptsLeft = entry.attemptsLeft - 1;
    if (attemptsLeft <= 0) {
      await prisma.verificationChallenge.delete({ where: { id: entry.id } });
      throw new HttpError(429, "VERIFICATION_ATTEMPTS_EXCEEDED", "Too many incorrect attempts. Request a new code.");
    }
    await prisma.verificationChallenge.update({
      where: { id: entry.id },
      data: { attemptsLeft },
    });
    throw new HttpError(400, "INVALID_VERIFICATION_CODE", "Verification code is incorrect.");
  }

  await prisma.verificationChallenge.delete({ where: { id: entry.id } });
}

async function enforceVerificationAbuse(method, destination, requestIp) {
  const windowMs = 15 * 60 * 1000;
  const now = new Date();
  const scopes = [
    { type: "destination", key: `${method}:${destination}`, limit: 5 },
  ];
  if (requestIp) scopes.push({ type: "ip", key: requestIp, limit: 30 });

  for (const scope of scopes) {
    const scopeKeyHash = createHash("sha256").update(scope.key).digest("hex");
    let record = await prisma.verificationAbuseRecord.findUnique({
      where: { scopeType_scopeKeyHash: { scopeType: scope.type, scopeKeyHash } },
    });

    if (record?.blockedUntil && record.blockedUntil > now) {
      const seconds = Math.ceil((record.blockedUntil.getTime() - now.getTime()) / 1000);
      throw new HttpError(429, "VERIFICATION_ABUSE_LIMITED", `Too many verification requests. Try again in ${seconds} seconds.`);
    }

    const windowExpired = !record || record.windowStartedAt <= new Date(now.getTime() - windowMs);
    const nextCount = windowExpired ? 1 : record.requestCount + 1;
    const blockedUntil = nextCount > scope.limit ? new Date(now.getTime() + windowMs) : null;

    if (record) {
      record = await prisma.verificationAbuseRecord.update({
        where: { id: record.id },
        data: {
          requestCount: nextCount,
          windowStartedAt: windowExpired ? now : record.windowStartedAt,
          blockedUntil,
        },
      });
    } else {
      record = await prisma.verificationAbuseRecord.create({
        data: { scopeType: scope.type, scopeKeyHash, requestCount: 1, windowStartedAt: now },
      });
    }

    if (blockedUntil) {
      throw new HttpError(429, "VERIFICATION_ABUSE_LIMITED", "Too many verification requests. Try again later.");
    }
  }
}
