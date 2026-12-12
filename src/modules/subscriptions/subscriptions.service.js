import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";
import { ANNUAL_DAYS, FREE_TRIAL_DAYS, MONTHLY_DAYS, PLAN_CATALOG } from "./plans.js";

function addDays(date, days) {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function resolveStatus(subscription) {
  const end = subscription.plan === "FREE_TRIAL" ? subscription.trialEndsAt : subscription.periodEndsAt;
  if (!end || end.getTime() <= Date.now()) return { status: "EXPIRED", daysRemaining: null };
  return {
    status: subscription.plan === "FREE_TRIAL" ? "TRIALING" : "ACTIVE",
    daysRemaining: Math.ceil((end.getTime() - Date.now()) / 86_400_000),
  };
}

function toView(subscription) {
  const status = resolveStatus(subscription);
  return {
    ...subscription,
    planName: PLAN_CATALOG.find((plan) => plan.plan === subscription.plan)?.name ?? subscription.plan,
    trialUsed: Boolean(subscription.trialStartedAt),
    ...status,
  };
}

async function getOrCreateSubscription(businessId) {
  const existing = await prisma.subscription.findUnique({ where: { businessId } });
  if (existing) return existing;
  const now = new Date();
  return prisma.subscription.create({
    data: {
      businessId,
      plan: "FREE_TRIAL",
      trialStartedAt: now,
      trialEndsAt: addDays(now, FREE_TRIAL_DAYS),
    },
  });
}

export async function getSubscription(businessId) {
  return toView(await getOrCreateSubscription(businessId));
}

export function getPlans() {
  return PLAN_CATALOG;
}

export async function startTrial(businessId) {
  const subscription = await getOrCreateSubscription(businessId);
  if (subscription.trialStartedAt) {
    throw new HttpError(409, "TRIAL_ALREADY_USED", "The free trial has already been used for this business.");
  }
  const now = new Date();
  const updated = await prisma.subscription.update({
    where: { id: subscription.id },
    data: { plan: "FREE_TRIAL", trialStartedAt: now, trialEndsAt: addDays(now, FREE_TRIAL_DAYS) },
  });
  return toView(updated);
}

export async function selectPlan(businessId, plan, billingCycle) {
  if (plan === "FREE_TRIAL") return startTrial(businessId);
  if (!["BASIC", "STANDARD", "PREMIUM"].includes(plan)) {
    throw new HttpError(400, "INVALID_PLAN", "Choose a valid subscription plan.");
  }

  const subscription = await getOrCreateSubscription(businessId);
  const now = new Date();
  const currentEnd = subscription.periodEndsAt?.getTime() > now.getTime() ? subscription.periodEndsAt : now;
  const days = billingCycle === "annual" ? ANNUAL_DAYS : MONTHLY_DAYS;
  const updated = await prisma.subscription.update({
    where: { id: subscription.id },
    data: { plan, periodEndsAt: addDays(currentEnd, days) },
  });
  return toView(updated);
}
