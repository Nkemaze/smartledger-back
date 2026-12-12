import "dotenv/config";
import { PrismaClient } from "@prisma/client";

// Reuse a single client instance for the lifetime of this Node process.
export const prisma = new PrismaClient();
