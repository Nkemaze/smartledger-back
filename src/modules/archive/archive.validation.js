import { z } from "zod";

export const createDocumentSchema = z.object({
  type: z.enum(["receipt", "invoice", "statement"]),
  transactionId: z.string().uuid().nullable().optional(),
});
