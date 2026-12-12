import { randomInt } from "node:crypto";
import { HttpError } from "../../utils/http-error.js";
import { isEmailConfigured, sendSignupVerificationEmail } from "../../services/email.service.js";

const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 45 * 1000;
const MAX_ATTEMPTS = 5;
const verifications = new Map();
const otpEntries = new Map();

export async function requestOtp(phone) {
  if (process.env.NODE_ENV === "production") {
    throw new HttpError(503, "OTP_DELIVERY_UNAVAILABLE", "Configure an SMS or WhatsApp provider before requesting OTPs in production.");
  }
  const code = String(randomInt(100000, 1000000));
  otpEntries.set(phone.trim(), { code, expiresAt: Date.now() + CODE_TTL_MS, attemptsLeft: MAX_ATTEMPTS });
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
  if (entry.code !== code) {
    entry.attemptsLeft -= 1;
    if (entry.attemptsLeft <= 0) {
      otpEntries.delete(key);
      throw new HttpError(429, "OTP_ATTEMPTS_EXCEEDED", "Too many incorrect attempts. Request a new code.");
    }
    throw new HttpError(400, "INVALID_OTP", "OTP is incorrect.");
  }
  otpEntries.delete(key);
}

function verificationKey(method, destination) {
  const normalizedDestination = method === "email" ? destination.trim().toLowerCase() : destination.trim();
  return `${method}:${normalizedDestination}`;
}

export async function requestSignupVerification(method, destination) {
  if (method === "email" && !isEmailConfigured() && process.env.NODE_ENV === "production") {
    throw new HttpError(503, "EMAIL_NOT_CONFIGURED", "Configure SMTP before requesting email verification in production.");
  }
  if (method === "whatsapp" && process.env.NODE_ENV === "production") {
    throw new HttpError(503, "WHATSAPP_NOT_CONFIGURED", "WhatsApp verification delivery is not configured in this JavaScript version.");
  }

  const key = verificationKey(method, destination);
  const current = verifications.get(key);
  if (current && current.resendAt > Date.now()) {
    const seconds = Math.ceil((current.resendAt - Date.now()) / 1000);
    throw new HttpError(429, "VERIFICATION_RATE_LIMITED", `Wait ${seconds} seconds before requesting another code.`);
  }

  const code = String(randomInt(100000, 1000000));
  verifications.set(key, {
    code,
    expiresAt: Date.now() + CODE_TTL_MS,
    resendAt: Date.now() + RESEND_COOLDOWN_MS,
    attemptsLeft: MAX_ATTEMPTS,
  });

  try {
    if (method === "email" && isEmailConfigured()) {
      await sendSignupVerificationEmail(destination, code);
      return { delivery: "email", expiresInSeconds: CODE_TTL_MS / 1000 };
    }

    if (process.env.NODE_ENV === "production") {
      throw new HttpError(503, "VERIFICATION_UNAVAILABLE", "No verification delivery provider is configured.");
    }
    console.info("[LOCAL VERIFICATION] Development verification code: %s", code);
    return { delivery: "local-console", expiresInSeconds: CODE_TTL_MS / 1000 };
  } catch (error) {
    verifications.delete(key);
    throw error;
  }
}

export function consumeSignupVerification(method, destination, code) {
  const key = verificationKey(method, destination);
  const entry = verifications.get(key);

  if (!entry || entry.expiresAt <= Date.now()) {
    verifications.delete(key);
    throw new HttpError(400, "VERIFICATION_EXPIRED", "Verification code expired. Request a new code.");
  }

  if (entry.code !== code) {
    entry.attemptsLeft -= 1;
    if (entry.attemptsLeft <= 0) {
      verifications.delete(key);
      throw new HttpError(429, "VERIFICATION_ATTEMPTS_EXCEEDED", "Too many incorrect attempts. Request a new code.");
    }
    throw new HttpError(400, "INVALID_VERIFICATION_CODE", "Verification code is incorrect.");
  }

  verifications.delete(key);
}
