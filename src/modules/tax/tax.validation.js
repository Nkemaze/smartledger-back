import { z } from "zod";

const MAX_MONEY = 9_999_999_999.99;
const periodSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Period must be YYYY-MM.");

export const taxPeriodQuerySchema = z.object({ period: periodSchema.optional() });
export const createFilingSchema = z.object({
  period: periodSchema,
  vatCollected: z.coerce.number().min(0).max(MAX_MONEY).optional(),
  vatPaid: z.coerce.number().min(0).max(MAX_MONEY).optional(),
  dueDate: z.string().datetime().optional(),
});
export const updateFilingSchema = z.object({
  vatCollected: z.coerce.number().min(0).max(MAX_MONEY).optional(),
  vatPaid: z.coerce.number().min(0).max(MAX_MONEY).optional(),
  status: z.enum(["DRAFT", "SUBMITTED", "PAID"]).optional(),
  dueDate: z.string().datetime().nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one filing field must be provided.");
