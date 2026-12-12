import { z } from "zod";

const dataSchema = z.record(z.string(), z.unknown());
export const syncPushSchema = z.object({
  changes: z.array(z.object({
    id: z.string().uuid(),
    entity: z.enum(["transaction", "product", "customer", "supplier"]),
    action: z.enum(["create", "update", "delete"]),
    data: dataSchema.default({}),
    clientUpdatedAt: z.string().datetime(),
  })).min(1).max(100),
});

export const syncPullSchema = z.object({
  since: z.string().datetime().optional(),
});
