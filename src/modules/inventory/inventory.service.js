import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";

function pageInfo({ page, limit }, total) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}

export async function listProducts(businessId, filters) {
  const where = {
    businessId,
    ...(filters.search ? {
      OR: [
        { name: { contains: filters.search, mode: "insensitive" } },
        { sku: { contains: filters.search, mode: "insensitive" } },
      ],
    } : {}),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.lowStock ? { stockQuantity: { lte: prisma.product.fields.reorderThreshold } } : {}),
  };
  const skip = (filters.page - 1) * filters.limit;
  const [total, data] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({ where, orderBy: { name: "asc" }, skip, take: filters.limit }),
  ]);
  return { data, pagination: pageInfo(filters, total) };
}

export async function getProduct(businessId, productId) {
  const product = await prisma.product.findFirst({ where: { id: productId, businessId } });
  if (!product) throw new HttpError(404, "PRODUCT_NOT_FOUND", "Product was not found.");
  return product;
}

export async function createProduct(businessId, input) {
  return prisma.product.create({ data: { businessId, ...input } });
}

export async function updateProduct(businessId, productId, input) {
  await getProduct(businessId, productId);
  return prisma.product.update({ where: { id: productId }, data: input });
}

export async function adjustStock(businessId, productId, userId, input) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findFirst({ where: { id: productId, businessId } });
    if (!product) throw new HttpError(404, "PRODUCT_NOT_FOUND", "Product was not found.");

    const where = { id: productId, businessId };
    const data = input.quantity > 0
      ? { stockQuantity: { increment: input.quantity } }
      : { stockQuantity: { decrement: Math.abs(input.quantity) } };
    if (input.quantity < 0) {
      where.stockQuantity = { gte: Math.abs(input.quantity) };
    }

    const changed = await tx.product.updateMany({ where, data });
    if (changed.count !== 1) {
      throw new HttpError(409, "INSUFFICIENT_STOCK", `Insufficient stock. Current quantity is ${product.stockQuantity}.`);
    }

    const updated = await tx.product.findUnique({ where: { id: productId } });
    if (product.stockQuantity > product.reorderThreshold && updated.stockQuantity <= updated.reorderThreshold) {
      await tx.notification.create({
        data: {
          businessId,
          type: "low_stock",
          message: `Low stock alert: ${updated.name} has ${updated.stockQuantity} left (threshold ${updated.reorderThreshold}).`,
          channel: "in_app",
        },
      });
    }
    await tx.auditLog.create({
      data: {
        businessId,
        userId,
        entityType: "Product",
        entityId: productId,
        action: "stock_adjustment",
        changes: {
          quantityDelta: input.quantity,
          reason: input.reason ?? null,
          before: product.stockQuantity,
          after: updated.stockQuantity,
        },
      },
    });
    return updated;
  });
}

export async function deleteProduct(businessId, productId) {
  await getProduct(businessId, productId);
  const usedByTransactions = await prisma.transactionItem.count({ where: { productId } });
  if (usedByTransactions > 0) {
    throw new HttpError(409, "PRODUCT_IN_USE", "A product with transaction history cannot be deleted.");
  }
  await prisma.product.delete({ where: { id: productId } });
}
