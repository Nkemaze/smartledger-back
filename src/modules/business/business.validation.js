import { z } from "zod";

export const updateBusinessSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  shopType: z.string().trim().min(2).max(60).optional(),
  currency: z.string().trim().min(1).max(8).optional(),
  taxId: z.string().trim().max(80).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  phone: z.string().trim().max(24).nullable().optional(),
  vatRate: z.coerce.number().min(0).max(100).nullable().optional(),
  filingFrequency: z.enum(["MONTHLY", "QUARTERLY", "ANNUALLY"]).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one business field must be provided.");
