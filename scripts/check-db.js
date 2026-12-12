import "dotenv/config";
import { prisma } from "../src/config/prisma.js";

try {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  console.info("Connected to the configured PostgreSQL database.");
} catch (error) {
  console.error("Could not connect to PostgreSQL. Check DATABASE_URL and confirm the local role/database exist.");
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
