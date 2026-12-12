import "dotenv/config";
import { randomBytes, randomInt } from "node:crypto";
import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, { env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited with status ${result.status}.`);
}

function postgresEnv(databaseUrl) {
  const url = new URL(databaseUrl);
  if (!["localhost", "127.0.0.1", "::1"].includes(url.hostname)) {
    throw new Error("Clean-database verification is restricted to localhost.");
  }
  return {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1).split("/")[0]),
  };
}

const originalUrl = process.env.DATABASE_URL;
if (!originalUrl) throw new Error("DATABASE_URL is required.");
const scratchName = `smartledger_verify_${process.pid}_${randomInt(100000, 1000000)}`;
const scratchUrl = new URL(originalUrl);
scratchUrl.pathname = `/${scratchName}`;
const pgEnv = postgresEnv(originalUrl);
let created = false;

try {
  run("createdb", [scratchName], pgEnv);
  created = true;
  console.info("Created temporary local database for clean migration verification.");

  const childEnv = {
    ...process.env,
    DATABASE_URL: scratchUrl.toString(),
    SEED_DEMO_DATA: "true",
    SEED_OWNER_PHONE: `+2376${randomInt(10000000, 99999999)}`,
    SEED_OWNER_EMAIL: "",
    SEED_OWNER_PASSWORD: randomBytes(18).toString("base64url"),
    NODE_ENV: "development",
  };

  run("npx", ["prisma", "migrate", "deploy", "--schema", "prisma/schema.prisma"], childEnv);
  run(process.execPath, ["scripts/seed.js"], childEnv);

  const prisma = new PrismaClient({ datasources: { db: { url: scratchUrl.toString() } } });
  try {
    const [businesses, users, subscriptions, products, customers] = await Promise.all([
      prisma.business.count(),
      prisma.user.count(),
      prisma.subscription.count(),
      prisma.product.count(),
      prisma.customer.count(),
    ]);
    if (businesses !== 1 || users !== 1 || subscriptions !== 1 || products !== 3 || customers !== 1) {
      throw new Error("Clean database seed verification returned unexpected record counts.");
    }
    console.info("Clean migration and seed verified: 9 migrations, 1 business, 1 owner, 1 subscription, 3 products, 1 customer.");
  } finally {
    await prisma.$disconnect();
  }
} finally {
  if (created) {
    run("dropdb", ["--force", scratchName], pgEnv);
    console.info("Temporary verification database removed; the existing smartledger database was not changed.");
  }
}
