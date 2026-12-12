import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../src/config/prisma.js";

const DEMO_BUSINESS_ID = "11111111-1111-4111-8111-111111111111";
const DEMO_OWNER_ID = "22222222-2222-4222-8222-222222222222";
const DEMO_CUSTOMER_ID = "44444444-4444-4444-8444-444444444444";

const products = [
  {
    id: "33333333-3333-4333-8333-333333333331",
    name: "Rice 5kg",
    sku: "DEMO-RICE-5",
    category: "Food & Staples",
    unitPrice: 4500,
    stockQuantity: 40,
    reorderThreshold: 5,
  },
  {
    id: "33333333-3333-4333-8333-333333333332",
    name: "Palm Oil 5L",
    sku: "DEMO-OIL-5",
    category: "Food & Staples",
    unitPrice: 6800,
    stockQuantity: 24,
    reorderThreshold: 5,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    name: "Laundry Detergent 3kg",
    sku: "DEMO-DTG-3",
    category: "Household",
    unitPrice: 4200,
    stockQuantity: 16,
    reorderThreshold: 4,
  },
];

function requireSeedConfig() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The demo seed is disabled in production.");
  }

  if (process.env.SEED_DEMO_DATA !== "true") {
    throw new Error("Set SEED_DEMO_DATA=true in your private .env to explicitly enable demo data.");
  }

  const phone = process.env.SEED_OWNER_PHONE?.trim();
  const password = process.env.SEED_OWNER_PASSWORD;
  const email = process.env.SEED_OWNER_EMAIL?.trim() || null;

  if (!phone || !password) {
    throw new Error("Set SEED_OWNER_PHONE and SEED_OWNER_PASSWORD in your private .env before seeding.");
  }

  if (password.length < 12) {
    throw new Error("SEED_OWNER_PASSWORD must be at least 12 characters.");
  }

  return { phone, password, email };
}

async function seed() {
  const { phone, password, email } = requireSeedConfig();
  const passwordHash = await bcrypt.hash(password, 12);
  const trialEndsAt = new Date();
  trialEndsAt.setDate(trialEndsAt.getDate() + 30);

  await prisma.$transaction(async (tx) => {
    const business = await tx.business.upsert({
      where: { id: DEMO_BUSINESS_ID },
      create: {
        id: DEMO_BUSINESS_ID,
        name: "SmartLedger Demo Shop",
        shopType: "grocery",
        currency: "XAF",
        vatRate: 7.5,
        filingFrequency: "MONTHLY",
      },
      // Do not reset a seeded business or its records when rerunning the seed.
      update: {},
    });

    if (business.name !== "SmartLedger Demo Shop") {
      throw new Error("The reserved demo business ID is already used by another business.");
    }

    const existingOwner = await tx.user.findUnique({ where: { phone } });
    if (existingOwner && existingOwner.businessId !== business.id) {
      throw new Error("SEED_OWNER_PHONE belongs to a different business; choose a fresh local demo phone.");
    }

    if (email) {
      const existingEmail = await tx.user.findUnique({
        where: { email },
        select: { phone: true },
      });
      if (existingEmail && existingEmail.phone !== phone) {
        throw new Error("SEED_OWNER_EMAIL is already in use; choose a unique email or leave it blank.");
      }
    }

    if (!existingOwner) {
      await tx.user.create({
        data: {
          id: DEMO_OWNER_ID,
          businessId: business.id,
          name: "Demo Owner",
          phone,
          email,
          passwordHash,
          role: "OWNER",
        },
      });
    }

    await tx.subscription.upsert({
      where: { businessId: business.id },
      create: {
        businessId: business.id,
        plan: "FREE_TRIAL",
        trialStartedAt: new Date(),
        trialEndsAt,
      },
      update: {},
    });

    for (const product of products) {
      const savedProduct = await tx.product.upsert({
        where: { id: product.id },
        create: { ...product, businessId: business.id },
        // Preserve stock or prices adjusted after the initial seed.
        update: {},
      });

      if (savedProduct.businessId !== business.id) {
        throw new Error(`Reserved demo product ID ${product.id} belongs to another business.`);
      }
    }

    const customer = await tx.customer.upsert({
      where: { id: DEMO_CUSTOMER_ID },
      create: {
        id: DEMO_CUSTOMER_ID,
        businessId: business.id,
        name: "Demo Customer",
        phone: null,
        email: null,
      },
      update: {},
    });

    if (customer.businessId !== business.id) {
      throw new Error("The reserved demo customer ID belongs to another business.");
    }
  });

  console.info("Local demo seed completed (business, owner, subscription, 3 products, 1 customer).");
  console.info("Seed is repeatable and leaves existing records unchanged.");
}

try {
  await seed();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
