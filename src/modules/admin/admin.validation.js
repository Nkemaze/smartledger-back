import { z } from "zod";

export const adminListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
});

export const setUserActiveSchema = z.object({
  isActive: z.boolean(),
});

export const extendSubscriptionSchema = z.object({
  days: z.number().int().min(1).max(365),
});
