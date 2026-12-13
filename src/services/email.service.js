import nodemailer from "nodemailer";
import { HttpError } from "../utils/http-error.js";
import { signupVerificationTemplate } from "./email-template.service.js";

let cachedTransporter;

function smtpSettings() {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  const port = Number(process.env.SMTP_PORT ?? 587);
  if (!host || !from) return null;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new HttpError(500, "SMTP_MISCONFIGURED", "SMTP_PORT must be a valid TCP port.");
  }
  return {
    host,
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    from,
    user: process.env.SMTP_USER?.trim(),
    password: process.env.SMTP_PASSWORD,
  };
}

export function isEmailConfigured() {
  return Boolean(smtpSettings());
}

function getTransporter(settings) {
  if (cachedTransporter) return cachedTransporter;
  cachedTransporter = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    auth: settings.user ? { user: settings.user, pass: settings.password ?? "" } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return cachedTransporter;
}

export async function verifyEmailSmtp() {
  const settings = smtpSettings();
  if (!settings) {
    throw new HttpError(503, "EMAIL_NOT_CONFIGURED", "Set SMTP_HOST and EMAIL_FROM in the private .env file first.");
  }
  try {
    await getTransporter(settings).verify();
    return { configured: true, host: settings.host, port: settings.port, secure: settings.secure };
  } catch {
    throw new HttpError(502, "SMTP_CONNECTION_FAILED", "Could not connect or authenticate with the configured SMTP server. Check host, port, TLS, username, and app password.");
  }
}

export async function sendEmail({ to, subject, text, html }) {
  const settings = smtpSettings();
  if (!settings) {
    throw new HttpError(503, "EMAIL_NOT_CONFIGURED", "Configure SMTP_HOST and EMAIL_FROM before sending email.");
  }

  try {
    const result = await getTransporter(settings).sendMail({
      from: settings.from,
      to,
      subject,
      text,
      html,
    });
    return { providerMessageId: typeof result?.messageId === "string" ? result.messageId : null };
  } catch {
    throw new HttpError(502, "EMAIL_DELIVERY_FAILED", "The email could not be sent. The delivery service will retry when possible.");
  }
}

export async function sendSignupVerificationEmail(to, code) {
  const template = signupVerificationTemplate(code);
  await sendEmail({ to, ...template });
}
