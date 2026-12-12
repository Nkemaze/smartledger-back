import { z } from "zod";

export const reportRangeSchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
}).refine((value) => !value.from || !value.to || new Date(value.from) <= new Date(value.to), {
  path: ["to"],
  message: "The to date must be on or after the from date.",
});
