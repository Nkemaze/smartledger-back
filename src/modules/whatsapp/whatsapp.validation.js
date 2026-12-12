import { z } from "zod";

export const sendMessageSchema = z.object({
  to: z.string().trim().min(8).max(24),
  text: z.string().trim().min(1).max(4000).optional(),
  templateName: z.string().trim().min(2).max(100).regex(/^[a-z0-9_]+$/i).optional(),
  parameters: z.array(z.string().max(1000)).max(20).optional(),
}).refine((value) => Boolean(value.text) !== Boolean(value.templateName), "Provide either text or templateName, but not both.");
export const dailySummarySettingsSchema = z.object({ enabled: z.boolean() });
export const replySchema = z.object({ text: z.string().trim().min(1).max(4000) });
