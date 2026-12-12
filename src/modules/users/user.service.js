import bcrypt from "bcryptjs";
import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";

const staffSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  role: true,
  isActive: true,
  monthlyTarget: true,
  createdAt: true,
};

async function findBusinessStaff(businessId, staffId) {
  const staff = await prisma.user.findFirst({
    where: { id: staffId, businessId },
    select: staffSelect,
  });
  if (!staff) {
    throw new HttpError(404, "STAFF_NOT_FOUND", "Staff member was not found.");
  }
  if (staff.role === "OWNER") {
    throw new HttpError(403, "OWNER_PROTECTED", "The business owner cannot be modified through staff management.");
  }
  return staff;
}

export async function listStaff(businessId) {
  return prisma.user.findMany({
    where: { businessId },
    select: staffSelect,
    orderBy: { createdAt: "asc" },
  });
}

export async function addStaff(businessId, input) {
  const conflict = await prisma.user.findFirst({
    where: {
      OR: [
        { phone: input.phone },
        ...(input.email ? [{ email: input.email }] : []),
      ],
    },
    select: { id: true },
  });
  if (conflict) {
    throw new HttpError(409, "USER_ALREADY_EXISTS", "A user with this phone or email already exists.");
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  return prisma.user.create({
    data: {
      businessId,
      name: input.name,
      phone: input.phone,
      email: input.email,
      passwordHash,
      role: input.role,
      monthlyTarget: input.monthlyTarget,
    },
    select: staffSelect,
  });
}

export async function updateStaffRole(businessId, staffId, input) {
  await findBusinessStaff(businessId, staffId);
  return prisma.user.update({
    where: { id: staffId },
    data: { role: input.role },
    select: staffSelect,
  });
}

export async function updateStaff(businessId, staffId, input) {
  await findBusinessStaff(businessId, staffId);

  if (input.phone || input.email) {
    const alternatives = [];
    if (input.phone) alternatives.push({ phone: input.phone });
    if (input.email) alternatives.push({ email: input.email });
    const conflict = await prisma.user.findFirst({
      where: { id: { not: staffId }, OR: alternatives },
      select: { id: true },
    });
    if (conflict) {
      throw new HttpError(409, "USER_ALREADY_EXISTS", "Another user already uses this phone or email.");
    }
  }

  return prisma.user.update({
    where: { id: staffId },
    data: input,
    select: staffSelect,
  });
}

export async function getStaffPerformance(businessId, staffId) {
  const staff = await findBusinessStaff(businessId, staffId);
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const [allSales, monthSales] = await Promise.all([
    prisma.transaction.aggregate({
      where: { businessId, userId: staffId, type: "INCOME" },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.transaction.aggregate({
      where: { businessId, userId: staffId, type: "INCOME", occurredAt: { gte: startOfMonth } },
      _sum: { amount: true },
      _count: true,
    }),
  ]);

  const totalSales = Number(allSales._sum.amount ?? 0);
  const monthRevenue = Number(monthSales._sum.amount ?? 0);
  const monthlyTarget = Number(staff.monthlyTarget ?? 0);

  return {
    staff,
    stats: {
      totalSales,
      totalTransactions: allSales._count,
      monthRevenue,
      monthTransactions: monthSales._count,
      averageSale: allSales._count ? totalSales / allSales._count : 0,
      monthlyTarget,
      targetProgress: monthlyTarget ? Math.round((monthRevenue / monthlyTarget) * 1000) / 10 : null,
    },
  };
}

export async function removeStaff(businessId, staffId) {
  await findBusinessStaff(businessId, staffId);
  return prisma.user.update({
    where: { id: staffId },
    data: { isActive: false },
    select: staffSelect,
  });
}
