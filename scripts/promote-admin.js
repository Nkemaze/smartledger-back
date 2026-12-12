import "dotenv/config";
import { prisma } from "../src/config/prisma.js";

async function promote() {
  const identifier = process.argv[2]?.trim();
  if (!identifier) {
    throw new Error("Provide the existing user's phone number or email address.");
  }

  const normalizedEmail = identifier.toLowerCase();
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: { equals: normalizedEmail, mode: "insensitive" } },
        { phone: identifier },
      ],
    },
    select: { id: true },
  });

  if (!user) {
    throw new Error("No matching user was found.");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { role: "SUPERADMIN", platformAdmin: true },
  });

  console.info("Existing user promoted to platform SUPERADMIN. They must log in again to receive updated token claims.");
}

try {
  await promote();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
