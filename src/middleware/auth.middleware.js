import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { asyncHandler } from "../utils/async-handler.js";
import { HttpError } from "../utils/http-error.js";

const roles = ["OWNER", "CASHIER", "ACCOUNTANT", "SUPERADMIN"];
const tokenPayloadSchema = z.object({
  userId: z.string().min(1).optional(),
  sub: z.string().min(1).optional(),
  businessId: z.string().min(1).nullable().optional(),
  role: z.enum(roles),
  platformAdmin: z.boolean().optional(),
}).refine((payload) => payload.userId || payload.sub, {
  message: "Token must include a userId or sub claim.",
});

export const authMiddleware = asyncHandler(async (req, _res, next) => {
  const match = /^Bearer\s+(.+)$/i.exec(req.get("authorization") ?? "");
  if (!match) {
    throw new HttpError(401, "UNAUTHORIZED", "A valid Bearer token is required.");
  }

  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32 || secret.startsWith("replace_")) {
    throw new HttpError(500, "AUTH_NOT_CONFIGURED", "Authentication is not configured.");
  }

  let decoded;
  try {
    decoded = jwt.verify(match[1], secret, { algorithms: ["HS256"] });
  } catch {
    throw new HttpError(401, "UNAUTHORIZED", "The access token is invalid or expired.");
  }
  const result = tokenPayloadSchema.safeParse(decoded);
  if (!result.success) {
    throw new HttpError(401, "UNAUTHORIZED", "The access token is invalid or expired.");
  }

  const userId = result.data.userId ?? result.data.sub;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, businessId: true, role: true, platformAdmin: true, isActive: true },
  });
  if (!user || !user.isActive) {
    throw new HttpError(401, "UNAUTHORIZED", "The account is inactive or no longer exists.");
  }

  req.user = {
    userId: user.id,
    businessId: user.businessId,
    role: user.role,
    platformAdmin: user.platformAdmin,
  };
  return next();
});

export function requireRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new HttpError(401, "UNAUTHORIZED", "Authentication is required."));
    }

    // OWNER has full access to business endpoints; other roles must be explicit.
    if (req.user.role === "OWNER" || allowedRoles.includes(req.user.role)) {
      return next();
    }

    return next(new HttpError(403, "FORBIDDEN", "You do not have permission to access this resource."));
  };
}

export function getBusinessId(req) {
  if (!req.user?.businessId) {
    throw new HttpError(403, "BUSINESS_REQUIRED", "This account is not associated with a business.");
  }

  return req.user.businessId;
}
