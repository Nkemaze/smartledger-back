import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";
import { isEmailConfigured } from "../../services/email.service.js";
import { consumeSignupVerification, requestOtp as requestPhoneOtp, requestSignupVerification, verifyOtp } from "./verification.service.js";

const DEFAULT_TOKEN_TTL = "7d";

function jwtSettings() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32 || secret.startsWith("replace_")) {
    throw new HttpError(500, "AUTH_NOT_CONFIGURED", "Set a strong JWT_SECRET (at least 32 characters) in the private environment.");
  }
  return {
    secret,
    expiresIn: process.env.JWT_EXPIRES_IN || DEFAULT_TOKEN_TTL,
  };
}

function createToken(user) {
  const { secret, expiresIn } = jwtSettings();
  return jwt.sign({
    userId: user.id,
    businessId: user.businessId,
    role: user.role,
    platformAdmin: user.platformAdmin,
  }, secret, { expiresIn, algorithm: "HS256" });
}

function publicUser(user) {
  const { passwordHash: _passwordHash, ...safeUser } = user;
  return safeUser;
}

function verificationRequired() {
  if (process.env.SIGNUP_VERIFICATION_REQUIRED === "true") return true;
  return process.env.NODE_ENV === "production" && process.env.SIGNUP_VERIFICATION_REQUIRED !== "false";
}

export async function signup(input) {
  // Fail before writing anything if auth configuration is missing.
  jwtSettings();

  const existingPhone = await prisma.user.findUnique({ where: { phone: input.phone } });
  if (existingPhone) {
    throw new HttpError(409, "PHONE_IN_USE", "An account with this phone number already exists.");
  }

  if (input.email) {
    const existingEmail = await prisma.user.findUnique({ where: { email: input.email } });
    if (existingEmail) {
      throw new HttpError(409, "EMAIL_IN_USE", "An account with this email already exists.");
    }
  }

  const isVerificationRequired = verificationRequired();
  if (isVerificationRequired && (!input.verificationMethod || !input.verificationCode)) {
    throw new HttpError(400, "VERIFICATION_REQUIRED", "Request and provide a signup verification code first.");
  }
  if (input.verificationMethod && input.verificationCode) {
    const destination = input.verificationMethod === "email" ? input.email : input.phone;
    if (!destination) {
      throw new HttpError(400, "VERIFICATION_DESTINATION_REQUIRED", "A destination is required for verification.");
    }
    await consumeSignupVerification(input.verificationMethod, destination, input.verificationCode);
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const now = new Date();
  const trialEndsAt = new Date(now);
  trialEndsAt.setDate(trialEndsAt.getDate() + 30);

  const business = await prisma.business.create({
    data: {
      name: input.businessName,
      shopType: input.shopType,
      subscription: {
        create: {
          plan: "FREE_TRIAL",
          trialStartedAt: now,
          trialEndsAt,
        },
      },
      users: {
        create: {
          name: input.ownerName,
          phone: input.phone,
          email: input.email,
          passwordHash,
          role: "OWNER",
          phoneVerified: !isVerificationRequired || input.verificationMethod === "whatsapp",
          emailVerified: !isVerificationRequired || input.verificationMethod === "email",
        },
      },
    },
    include: {
      users: true,
      subscription: true,
    },
  });

  const owner = business.users[0];
  const { users: _users, ...publicBusiness } = business;

  return {
    token: createToken(owner),
    user: publicUser(owner),
    business: publicBusiness,
  };
}

export async function login(input) {
  jwtSettings();
  const identifier = input.identifier.trim();
  const normalizedEmail = identifier.toLowerCase();
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: { equals: normalizedEmail, mode: "insensitive" } },
        { phone: identifier },
      ],
    },
  });

  if (!user || !user.isActive) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email/phone or password.");
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordMatches) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email/phone or password.");
  }

  return {
    token: createToken(user),
    user: publicUser(user),
  };
}

export async function requestVerification(input, requestIp) {
  const destination = input.method === "email" ? input.destination.toLowerCase() : input.destination;
  const result = await requestSignupVerification(input.method, destination, requestIp);
  return {
    message: result.delivery === "email" ? "Verification email sent." : "Local verification code generated; check the API server console.",
    ...result,
  };
}

export async function requestOtp(phone) {
  return requestPhoneOtp(phone);
}

export function verifyPhoneOtp(phone, code) {
  verifyOtp(phone, code);
  return { message: "Phone number verified." };
}

export function verificationChannels() {
  return {
    email: isEmailConfigured(),
    whatsapp: false,
    required: verificationRequired(),
    localConsoleCode: process.env.NODE_ENV !== "production",
    note: "External verification delivery is not configured in this local JavaScript version.",
  };
}
