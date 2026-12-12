import { z } from "zod";

const MAX_BALANCE = 9_999_999_999.99;

export const createCustomerSchema = z.object({
  name: z.string().trim().min(1).max(160),
  phone: z.string().trim().max(24).nullable().optional(),
  email: z.string().trim().email().max(254).toLowerCase().nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  balance: z.coerce.number().min(0).max(MAX_BALANCE).default(0),
});

export const updateCustomerSchema = createCustomerSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "At least one customer field must be provided.",
);

export const listCustomersSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
});
