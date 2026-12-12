import { z } from "zod";

const MAX_MONEY = 9_999_999_999.99;
const MAX_STOCK = 2_147_483_647;

export const createProductSchema = z.object({
  name: z.string().trim().min(1).max(160),
  sku: z.string().trim().max(80).nullable().optional(),
  category: z.string().trim().max(100).nullable().optional(),
  unitPrice: z.coerce.number().min(0).max(MAX_MONEY),
  stockQuantity: z.coerce.number().int().min(0).max(MAX_STOCK).default(0),
  reorderThreshold: z.coerce.number().int().min(0).max(MAX_STOCK).default(5),
});

export const updateProductSchema = createProductSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "At least one product field must be provided.",
);

export const adjustStockSchema = z.object({
  quantity: z.coerce.number().int().min(-MAX_STOCK).max(MAX_STOCK).refine((value) => value !== 0, "Quantity must not be zero."),
  reason: z.string().trim().max(240).optional(),
});

export const listProductsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(100).optional(),
  lowStock: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
});
