import { z } from "zod";

const MAX_MONEY = 9_999_999_999.99;

export const transactionItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(1_000_000),
  unitPrice: z.coerce.number().min(0).max(MAX_MONEY).optional(),
});

export const createTransactionSchema = z.object({
  type: z.enum(["INCOME", "EXPENSE"]),
  category: z.string().trim().min(1).max(100),
  amount: z.coerce.number().min(0).max(MAX_MONEY),
  description: z.string().trim().max(1000).nullable().optional(),
  occurredAt: z.string().datetime().optional(),
  customerId: z.string().uuid().nullable().optional(),
  vatRate: z.coerce.number().min(0).max(100).nullable().optional(),
  vatAmount: z.coerce.number().min(0).max(MAX_MONEY).nullable().optional(),
  items: z.array(transactionItemSchema).max(100).optional(),
}).superRefine((value, context) => {
  if (value.type === "EXPENSE" && value.items?.length) {
    context.addIssue({ code: "custom", path: ["items"], message: "Expense transactions cannot decrement sale inventory." });
  }
});

export const updateTransactionSchema = z.object({
  category: z.string().trim().min(1).max(100).optional(),
  amount: z.coerce.number().min(0).max(MAX_MONEY).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  occurredAt: z.string().datetime().optional(),
  customerId: z.string().uuid().nullable().optional(),
  vatRate: z.coerce.number().min(0).max(100).nullable().optional(),
  vatAmount: z.coerce.number().min(0).max(MAX_MONEY).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one transaction field must be provided.");

export const listTransactionsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  type: z.enum(["INCOME", "EXPENSE"]).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  category: z.string().trim().max(100).optional(),
  search: z.string().trim().max(100).optional(),
}).refine((value) => !value.from || !value.to || new Date(value.from) <= new Date(value.to), {
  path: ["to"],
  message: "The to date must be on or after the from date.",
});
