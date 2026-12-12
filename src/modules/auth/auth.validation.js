import { z } from "zod";

export const signUpSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  shopType: z.string().trim().min(2).max(60),
  ownerName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(8).max(24),
  email: z.string().trim().email().max(254).toLowerCase().optional(),
  password: z.string().min(8).max(128),
  verificationMethod: z.enum(["whatsapp", "email"]).optional(),
  verificationCode: z.string().regex(/^\d{6}$/).optional(),
}).superRefine((data, context) => {
  if (data.verificationMethod === "email" && !data.email) {
    context.addIssue({ code: "custom", path: ["email"], message: "An email address is required for email verification." });
  }
  if (Boolean(data.verificationMethod) !== Boolean(data.verificationCode)) {
    context.addIssue({ code: "custom", path: ["verificationCode"], message: "Provide both verification method and code, or neither." });
  }
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128),
});

export const requestVerificationSchema = z.object({
  method: z.enum(["whatsapp", "email"]),
  destination: z.string().trim().min(5).max(254),
}).superRefine((data, context) => {
  if (data.method === "email" && !z.string().email().safeParse(data.destination).success) {
    context.addIssue({ code: "custom", path: ["destination"], message: "Enter a valid email address." });
  }
  if (data.method === "whatsapp" && data.destination.length < 8) {
    context.addIssue({ code: "custom", path: ["destination"], message: "Enter a valid phone number." });
  }
});

export const otpRequestSchema = z.object({ phone: z.string().trim().min(8).max(24) });
export const otpVerifySchema = z.object({
  phone: z.string().trim().min(8).max(24),
  code: z.string().regex(/^\d{6}$/),
});
