import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";

function periodRange(period) {
  const [year, month] = period.split("-").map(Number);
  return { gte: new Date(Date.UTC(year, month - 1, 1)), lt: new Date(Date.UTC(year, month, 1)) };
}

export async function getTaxSummary(businessId) {
  const [income, expenses, sales, filings, business] = await Promise.all([
    prisma.transaction.aggregate({ where: { businessId, type: "INCOME" }, _sum: { vatAmount: true } }),
    prisma.transaction.aggregate({ where: { businessId, type: "EXPENSE" }, _sum: { vatAmount: true } }),
    prisma.transaction.aggregate({ where: { businessId, type: "INCOME" }, _sum: { amount: true } }),
    prisma.taxFiling.findMany({ where: { businessId }, orderBy: { period: "desc" } }),
    prisma.business.findUnique({ where: { id: businessId }, select: { vatRate: true } }),
  ]);
  const vatCollected = Number(income._sum.vatAmount ?? 0);
  const vatPaid = Number(expenses._sum.vatAmount ?? 0);
  return {
    vatCollected,
    vatPaid,
    vatNet: vatCollected - vatPaid,
    totalSales: Number(sales._sum.amount ?? 0),
    defaultVatRate: business?.vatRate ?? null,
    filings,
  };
}

export async function getVatLedger(businessId, period) {
  return prisma.transaction.findMany({
    where: {
      businessId,
      vatAmount: { not: null },
      ...(period ? { occurredAt: periodRange(period) } : {}),
    },
    select: {
      id: true,
      type: true,
      category: true,
      amount: true,
      vatRate: true,
      vatAmount: true,
      occurredAt: true,
      description: true,
      customer: { select: { id: true, name: true } },
    },
    orderBy: { occurredAt: "desc" },
  });
}

export async function listFilings(businessId) {
  return prisma.taxFiling.findMany({ where: { businessId }, orderBy: { period: "desc" } });
}

export async function createFiling(businessId, input) {
  const { gte, lt } = periodRange(input.period);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.taxFiling.findFirst({ where: { businessId, period: input.period } });
    if (existing) throw new HttpError(409, "FILING_EXISTS", `A filing for ${input.period} already exists.`);

    const [income, expenses] = await Promise.all([
      tx.transaction.aggregate({ where: { businessId, type: "INCOME", occurredAt: { gte, lt } }, _sum: { vatAmount: true } }),
      tx.transaction.aggregate({ where: { businessId, type: "EXPENSE", occurredAt: { gte, lt } }, _sum: { vatAmount: true } }),
    ]);
    return tx.taxFiling.create({
      data: {
        businessId,
        period: input.period,
        vatCollected: input.vatCollected ?? Number(income._sum.vatAmount ?? 0),
        vatPaid: input.vatPaid ?? Number(expenses._sum.vatAmount ?? 0),
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
      },
    });
  });
}

export async function updateFiling(businessId, filingId, input) {
  const filing = await prisma.taxFiling.findFirst({ where: { id: filingId, businessId } });
  if (!filing) throw new HttpError(404, "FILING_NOT_FOUND", "Tax filing was not found.");
  if (filing.status === "PAID" && input.status && input.status !== "PAID") {
    throw new HttpError(409, "FILING_FINALIZED", "A paid filing cannot be moved to another status.");
  }
  return prisma.taxFiling.update({
    where: { id: filingId },
    data: {
      ...input,
      ...(input.dueDate ? { dueDate: new Date(input.dueDate) } : {}),
      ...(input.status === "SUBMITTED" && !filing.submittedAt ? { submittedAt: new Date() } : {}),
    },
  });
}
