import { z } from "zod";

const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(2000),
});

export const chatSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  history: z.array(chatMessageSchema).max(20).default([]),
});
