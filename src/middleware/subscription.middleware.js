import { prisma } from "../config/prisma.js";
import { HttpError } from "../utils/http-error.js";

export async function requireActiveSubscription(req, _res, next) {
  try {
    if (!req.user) {
      throw new HttpError(401, "UNAUTHORIZED", "Authentication is required.");
    }

    if (req.user.platformAdmin && !req.user.businessId) {
      return next();
    }
    if (!req.user.businessId) {
      throw new HttpError(403, "BUSINESS_REQUIRED", "This account is not associated with a business.");
    }

    const subscription = await prisma.subscription.findUnique({ where: { businessId: req.user.businessId } });
    const now = Date.now();
    const active = subscription?.plan === "FREE_TRIAL"
      ? Boolean(subscription.trialEndsAt && subscription.trialEndsAt.getTime() > now)
      : Boolean(subscription?.periodEndsAt && subscription.periodEndsAt.getTime() > now);

    if (!active) {
      throw new HttpError(402, "SUBSCRIPTION_INACTIVE", "The business subscription is inactive or expired.");
    }
    return next();
  } catch (error) {
    return next(error);
  }
}
