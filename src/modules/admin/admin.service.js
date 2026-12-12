import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";

function paginationFor({ page = 1, limit = 20 }) {
  return { page, limit, skip: (page - 1) * limit, take: limit };
}

export async function getDashboardStats() {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [totalBusinesses, newBusinesses30d, totalUsers, activeSubscriptions, expiringSoon, trialingBusinesses] =
    await Promise.all([
      prisma.business.count(),
      prisma.business.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
      prisma.user.count(),
      prisma.subscription.count({
        where: { plan: { in: ["BASIC", "STANDARD", "PREMIUM"] }, periodEndsAt: { gt: now } },
      }),
      prisma.subscription.count({ where: { periodEndsAt: { gt: now, lte: sevenDaysAhead } } }),
      prisma.subscription.count({ where: { plan: "FREE_TRIAL", trialEndsAt: { gt: now } } }),
    ]);

  return { totalBusinesses, newBusinesses30d, totalUsers, activeSubscriptions, expiringSoon, trialingBusinesses };
}

export async function listBusinesses(filters) {
  const pagination = paginationFor(filters);
  const where = filters.search
    ? {
        OR: [
          { name: { contains: filters.search, mode: "insensitive" } },
          { shopType: { contains: filters.search, mode: "insensitive" } },
        ],
      }
    : {};
  const [total, data] = await Promise.all([
    prisma.business.count({ where }),
    prisma.business.findMany({
      where,
      include: {
        users: { select: { id: true, name: true, phone: true, email: true, role: true } },
        subscription: true,
      },
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    }),
  ]);

  return {
    data,
    pagination: { page: pagination.page, limit: pagination.limit, total, totalPages: Math.ceil(total / pagination.limit) },
  };
}

export async function getBusinessDetail(businessId) {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    include: {
      users: { select: { id: true, name: true, phone: true, email: true, role: true, isActive: true } },
      subscription: true,
      _count: { select: { products: true, customers: true, suppliers: true, transactions: true } },
    },
  });
  if (!business) {
    throw new HttpError(404, "BUSINESS_NOT_FOUND", "Business was not found.");
  }
  return business;
}

export async function listUsers(filters) {
  const pagination = paginationFor(filters);
  const where = filters.search
    ? {
        OR: [
          { name: { contains: filters.search, mode: "insensitive" } },
          { phone: { contains: filters.search } },
          { email: { contains: filters.search, mode: "insensitive" } },
        ],
      }
    : {};
  const [total, data] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        role: true,
        isActive: true,
        platformAdmin: true,
        business: { select: { id: true, name: true } },
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
    }),
  ]);

  return {
    data,
    pagination: { page: pagination.page, limit: pagination.limit, total, totalPages: Math.ceil(total / pagination.limit) },
  };
}

export async function setUserActive(userId, isActive) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) {
    throw new HttpError(404, "USER_NOT_FOUND", "User was not found.");
  }
  return prisma.user.update({
    where: { id: userId },
    data: { isActive },
    select: { id: true, name: true, phone: true, email: true, role: true, isActive: true },
  });
}

export async function extendSubscription(businessId, days) {
  const subscription = await prisma.subscription.findUnique({ where: { businessId } });
  if (!subscription) {
    throw new HttpError(404, "SUBSCRIPTION_NOT_FOUND", "Subscription was not found.");
  }

  const now = new Date();
  const currentEnd = subscription.plan === "FREE_TRIAL" ? subscription.trialEndsAt : subscription.periodEndsAt;
  const start = currentEnd && currentEnd.getTime() > now.getTime() ? currentEnd : now;
  const newEnd = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
  return prisma.subscription.update({
    where: { id: subscription.id },
    data: subscription.plan === "FREE_TRIAL" ? { trialEndsAt: newEnd } : { periodEndsAt: newEnd },
  });
}
