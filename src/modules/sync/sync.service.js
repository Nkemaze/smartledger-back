import { z } from "zod";
import { prisma } from "../../config/prisma.js";

const MAX_MONEY = 9_999_999_999.99;
const productSchema = z.object({
  name: z.string().trim().min(1).max(160), sku: z.string().max(80).nullable().optional(),
  category: z.string().max(100).nullable().optional(), unitPrice: z.number().min(0).max(MAX_MONEY),
  stockQuantity: z.number().int().min(0).max(2_147_483_647), reorderThreshold: z.number().int().min(0).max(2_147_483_647),
}).strict();
const customerSchema = z.object({
  name: z.string().trim().min(1).max(160), phone: z.string().max(24).nullable().optional(),
  email: z.string().email().max(254).nullable().optional(), address: z.string().max(300).nullable().optional(),
  balance: z.number().min(0).max(MAX_MONEY),
}).strict();
const supplierSchema = customerSchema;
const transactionSchema = z.object({
  type: z.enum(["INCOME", "EXPENSE"]), category: z.string().trim().min(1).max(100),
  amount: z.number().min(0).max(MAX_MONEY), description: z.string().max(1000).nullable().optional(),
  occurredAt: z.string().datetime(), customerId: z.string().uuid().nullable().optional(),
  vatRate: z.number().min(0).max(100).nullable().optional(), vatAmount: z.number().min(0).max(MAX_MONEY).nullable().optional(),
}).strict();
const schemas = { product: productSchema, customer: customerSchema, supplier: supplierSchema, transaction: transactionSchema };
const delegates = { product: "product", customer: "customer", supplier: "supplier", transaction: "transaction" };

function parseChangeData(entity, action, data) {
  if (action === "delete") return {};
  const schema = schemas[entity];
  const shape = action === "create" ? schema : schema.partial();
  const parsed = shape.safeParse(data);
  if (!parsed.success) {
    const error = new Error("Sync change data failed validation.");
    error.code = "INVALID_SYNC_DATA";
    throw error;
  }
  const output = parsed.data;
  if (entity === "transaction" && action === "create") output.occurredAt = new Date(output.occurredAt);
  if (entity === "transaction" && action === "update" && output.occurredAt) output.occurredAt = new Date(output.occurredAt);
  return output;
}

async function applyChange(businessId, userId, change) {
  return prisma.$transaction(async (tx) => {
    const delegate = tx[delegates[change.entity]];
    const existing = await delegate.findFirst({ where: { id: change.id, businessId } });
    const clientTime = new Date(change.clientUpdatedAt);

    if (existing && existing.updatedAt.getTime() > clientTime.getTime()) {
      return { id: change.id, status: "skipped_older_write" };
    }
    if (!existing && change.action === "update") {
      return { id: change.id, status: "not_found" };
    }

    const data = parseChangeData(change.entity, change.action, change.data);
    if (change.entity === "transaction" && data.customerId) {
      const customer = await tx.customer.findFirst({ where: { id: data.customerId, businessId }, select: { id: true } });
      if (!customer) {
        return { id: change.id, status: "invalid_reference" };
      }
    }

    if (change.action === "delete") {
      if (!existing) return { id: change.id, status: "not_found" };
      if (change.entity === "transaction") {
        const items = await tx.transactionItem.findMany({ where: { transactionId: change.id } });
        for (const item of items) {
          await tx.product.updateMany({ where: { id: item.productId, businessId }, data: { stockQuantity: { increment: item.quantity } } });
        }
        await tx.transactionItem.deleteMany({ where: { transactionId: change.id } });
      }
      await delegate.delete({ where: { id: change.id } });
    } else if (change.action === "create") {
      await delegate.create({ data: { id: change.id, businessId, ...data, ...(change.entity === "transaction" ? { userId } : {}) } });
    } else {
      await delegate.update({ where: { id: change.id }, data });
    }

    await tx.auditLog.create({
      data: {
        businessId,
        userId: userId ?? null,
        entityType: change.entity,
        entityId: change.id,
        action: change.action,
        changes: JSON.parse(JSON.stringify(data)),
      },
    });
    return { id: change.id, status: "applied" };
  });
}

export async function pushChanges(businessId, userId, changes) {
  const results = [];
  for (const change of changes) {
    try {
      results.push(await applyChange(businessId, userId, change));
    } catch (error) {
      console.error("Offline sync change failed", { entity: change.entity, action: change.action, code: error.code ?? "ERROR" });
      results.push({ id: change.id, status: error.code === "INVALID_SYNC_DATA" ? "invalid_data" : "failed" });
    }
  }
  return { results, applied: results.filter((result) => result.status === "applied").length };
}

export async function pullChanges(businessId, since) {
  const sinceDate = since ? new Date(since) : new Date(0);
  const where = { businessId, updatedAt: { gt: sinceDate } };
  const [products, transactions, customers, suppliers, deletions] = await Promise.all([
    prisma.product.findMany({ where }),
    prisma.transaction.findMany({ where, include: { items: true } }),
    prisma.customer.findMany({ where }),
    prisma.supplier.findMany({ where }),
    prisma.auditLog.findMany({
      where: { businessId, action: "delete", createdAt: { gt: sinceDate }, entityType: { in: ["product", "transaction", "customer", "supplier"] } },
      select: { entityType: true, entityId: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  return {
    serverTime: new Date().toISOString(),
    products,
    transactions,
    customers,
    suppliers,
    deletions: deletions.map(({ entityType, entityId, createdAt }) => ({ entity: entityType, id: entityId, deletedAt: createdAt })),
  };
}
