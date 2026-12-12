import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";

function pageInfo({ page, limit }, total) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}

function toDate(value) {
  return value ? new Date(value) : undefined;
}

async function ensureCustomerBelongsToBusiness(client, businessId, customerId) {
  if (!customerId) return;
  const customer = await client.customer.findFirst({ where: { id: customerId, businessId }, select: { id: true } });
  if (!customer) {
    throw new HttpError(400, "INVALID_CUSTOMER", "Customer does not belong to this business.");
  }
}

function calculateVat(amount, rate) {
  return Math.round((Number(amount) * Number(rate)) + Number.EPSILON) / 100;
}

export async function listTransactions(businessId, filters) {
  const where = {
    businessId,
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.from || filters.to ? {
      occurredAt: {
        ...(filters.from ? { gte: toDate(filters.from) } : {}),
        ...(filters.to ? { lte: toDate(filters.to) } : {}),
      },
    } : {}),
    ...(filters.search ? { description: { contains: filters.search, mode: "insensitive" } } : {}),
  };
  const skip = (filters.page - 1) * filters.limit;
  const [total, data] = await Promise.all([
    prisma.transaction.count({ where }),
    prisma.transaction.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true } },
        user: { select: { id: true, name: true } },
        items: true,
      },
      orderBy: { occurredAt: "desc" },
      skip,
      take: filters.limit,
    }),
  ]);
  return { data, pagination: pageInfo(filters, total) };
}

export async function getTransaction(businessId, transactionId) {
  const transaction = await prisma.transaction.findFirst({
    where: { id: transactionId, businessId },
    include: {
      customer: true,
      user: { select: { id: true, name: true } },
      items: { include: { product: true } },
    },
  });
  if (!transaction) throw new HttpError(404, "TRANSACTION_NOT_FOUND", "Transaction was not found.");
  return transaction;
}

export async function createTransaction(businessId, userId, input) {
  const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
  const vatAmount = input.vatAmount === undefined && input.vatRate != null
    ? calculateVat(input.amount, input.vatRate)
    : input.vatAmount;
  const items = input.items ?? [];

  return prisma.$transaction(async (tx) => {
    await ensureCustomerBelongsToBusiness(tx, businessId, input.customerId);

    if (!items.length) {
      return tx.transaction.create({
        data: {
          businessId,
          userId,
          type: input.type,
          category: input.category,
          amount: input.amount,
          description: input.description,
          customerId: input.customerId,
          vatRate: input.vatRate,
          vatAmount,
          occurredAt,
        },
        include: { items: true },
      });
    }

    const productIds = [...new Set(items.map((item) => item.productId))];
    const products = await tx.product.findMany({ where: { id: { in: productIds }, businessId } });
    if (products.length !== productIds.length) {
      throw new HttpError(400, "INVALID_PRODUCT", "One or more products do not belong to this business.");
    }

    const productById = new Map(products.map((product) => [product.id, product]));
    const totalQuantityByProduct = new Map();
    for (const item of items) {
      totalQuantityByProduct.set(item.productId, (totalQuantityByProduct.get(item.productId) ?? 0) + item.quantity);
    }

    for (const [productId, quantity] of totalQuantityByProduct) {
      const product = productById.get(productId);
      if (product.stockQuantity < quantity) {
        throw new HttpError(409, "INSUFFICIENT_STOCK", `Insufficient stock for "${product.name}" (${product.stockQuantity} available).`);
      }
    }

    const transaction = await tx.transaction.create({
      data: {
        businessId,
        userId,
        type: input.type,
        category: input.category,
        amount: input.amount,
        description: input.description,
        customerId: input.customerId,
        vatRate: input.vatRate,
        vatAmount,
        occurredAt,
        items: {
          create: items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice ?? productById.get(item.productId).unitPrice,
          })),
        },
      },
      include: { items: true },
    });

    for (const [productId, quantity] of totalQuantityByProduct) {
      const changed = await tx.product.updateMany({
        where: { id: productId, businessId, stockQuantity: { gte: quantity } },
        data: { stockQuantity: { decrement: quantity } },
      });
      if (changed.count !== 1) {
        const product = productById.get(productId);
        throw new HttpError(409, "INSUFFICIENT_STOCK", `Insufficient stock for "${product.name}" after a concurrent stock change.`);
      }

      const updatedProduct = await tx.product.findUnique({ where: { id: productId } });
      const previousProduct = productById.get(productId);
      if (previousProduct.stockQuantity > previousProduct.reorderThreshold && updatedProduct.stockQuantity <= updatedProduct.reorderThreshold) {
        await tx.notification.create({
          data: {
            businessId,
            type: "low_stock",
            message: `Low stock alert: ${updatedProduct.name} has ${updatedProduct.stockQuantity} left (threshold ${updatedProduct.reorderThreshold}).`,
            channel: "in_app",
          },
        });
      }
    }

    return transaction;
  });
}

export async function updateTransaction(businessId, transactionId, input) {
  const existing = await getTransaction(businessId, transactionId);
  await ensureCustomerBelongsToBusiness(prisma, businessId, input.customerId);

  const data = { ...input };
  const effectiveRate = input.vatRate === undefined ? existing.vatRate : input.vatRate;
  const effectiveAmount = input.amount === undefined ? existing.amount : input.amount;
  if (input.vatAmount === undefined && effectiveRate != null && (input.vatRate !== undefined || input.amount !== undefined)) {
    data.vatAmount = calculateVat(effectiveAmount, effectiveRate);
  }

  return prisma.transaction.update({
    where: { id: transactionId },
    data,
    include: { items: true },
  });
}

export async function deleteTransaction(businessId, transactionId) {
  const existing = await getTransaction(businessId, transactionId);

  await prisma.$transaction(async (tx) => {
    if (existing.type === "INCOME" && existing.items.length) {
      const quantities = new Map();
      for (const item of existing.items) {
        quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
      }
      for (const [productId, quantity] of quantities) {
        await tx.product.updateMany({
          where: { id: productId, businessId },
          data: { stockQuantity: { increment: quantity } },
        });
      }
    }

    await tx.transactionItem.deleteMany({ where: { transactionId } });
    await tx.transaction.delete({ where: { id: transactionId, businessId } });
  });
}

export async function getTotals(businessId, from, to) {
  const occurredAt = from || to
    ? { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) }
    : undefined;
  const [income, expenses] = await Promise.all([
    prisma.transaction.aggregate({ where: { businessId, type: "INCOME", occurredAt }, _sum: { amount: true }, _count: true }),
    prisma.transaction.aggregate({ where: { businessId, type: "EXPENSE", occurredAt }, _sum: { amount: true }, _count: true }),
  ]);
  const revenue = Number(income._sum.amount ?? 0);
  const expenseTotal = Number(expenses._sum.amount ?? 0);
  return {
    revenue,
    expenses: expenseTotal,
    profit: revenue - expenseTotal,
    transactionCount: income._count + expenses._count,
  };
}
