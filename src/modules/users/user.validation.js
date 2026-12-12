import { z } from "zod";

export const addStaffSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(8).max(24),
  email: z.string().trim().email().max(254).toLowerCase().optional(),
  password: z.string().min(8).max(128),
  role: z.enum(["CASHIER", "ACCOUNTANT"]),
  monthlyTarget: z.coerce.number().min(0).optional(),
});

export const updateStaffRoleSchema = z.object({
  role: z.enum(["CASHIER", "ACCOUNTANT"]),
});

export const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(8).max(24).optional(),
  email: z.string().trim().email().max(254).toLowerCase().nullable().optional(),
  isActive: z.boolean().optional(),
  monthlyTarget: z.coerce.number().min(0).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one staff field must be provided.");
