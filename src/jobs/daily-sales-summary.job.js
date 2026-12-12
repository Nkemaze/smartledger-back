import cron from "node-cron";
import { prisma } from "../config/prisma.js";
import { sendWhatsAppText } from "../services/communications.service.js";

function localDateParts(date, timezone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)]));
}

function zonedMidnight(parts, timezone) {
  const targetUtc = Date.UTC(parts.year, parts.month - 1, parts.day);
  const approximate = new Date(targetUtc + 12 * 60 * 60 * 1000);
  const local = localDateParts(approximate, timezone);
  const localAsUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
  const approximateOffset = localAsUtc - approximate.getTime();
  return new Date(targetUtc - approximateOffset);
}

export async function computeDailySummary(businessId, day = new Date(), timezone = process.env.DAILY_SUMMARY_TZ ?? "Africa/Douala") {
  const parts = localDateParts(day, timezone);
  const start = zonedMidnight(parts, timezone);
  const nextPartsDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
  const end = zonedMidnight({ year: nextPartsDate.getUTCFullYear(), month: nextPartsDate.getUTCMonth() + 1, day: nextPartsDate.getUTCDate() }, timezone);
  const [income, expenses, transactionCount] = await Promise.all([
    prisma.transaction.aggregate({ where: { businessId, type: "INCOME", occurredAt: { gte: start, lt: end } }, _sum: { amount: true } }),
    prisma.transaction.aggregate({ where: { businessId, type: "EXPENSE", occurredAt: { gte: start, lt: end } }, _sum: { amount: true } }),
    prisma.transaction.count({ where: { businessId, occurredAt: { gte: start, lt: end } } }),
  ]);
  const incomeTotal = Number(income._sum.amount ?? 0);
  const expenseTotal = Number(expenses._sum.amount ?? 0);
  return {
    date: `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`,
    income: incomeTotal,
    expenses: expenseTotal,
    profit: incomeTotal - expenseTotal,
    transactionCount,
  };
}

export async function runDailySalesSummary(day = new Date()) {
  const businesses = await prisma.business.findMany({
    select: {
      id: true,
      name: true,
      currency: true,
      users: { where: { isActive: true, role: "OWNER", dailySummaryEnabled: true }, select: { phone: true } },
    },
  });
  let sent = 0;
  for (const business of businesses) {
    const owner = business.users[0];
    if (!owner?.phone) continue;
    const summary = await computeDailySummary(business.id, day);
    const message = `${business.name} daily summary (${summary.date}): income ${summary.income.toLocaleString()} ${business.currency}, expenses ${summary.expenses.toLocaleString()} ${business.currency}, profit ${summary.profit.toLocaleString()} ${business.currency}, ${summary.transactionCount} transactions.`;
    try {
      await sendWhatsAppText(owner.phone, message);
      await prisma.notification.create({
        data: { businessId: business.id, type: "daily_summary", message: "Daily sales summary accepted by the configured WhatsApp adapter.", channel: "whatsapp" },
      });
      sent += 1;
    } catch (error) {
      console.warn("Daily summary was not delivered for a business; check local communications configuration.", error.code ?? "DELIVERY_FAILED");
    }
  }
  return { sent };
}

export function scheduleDailySalesSummary() {
  const expression = process.env.DAILY_SUMMARY_CRON ?? "0 20 * * *";
  const timezone = process.env.DAILY_SUMMARY_TZ ?? "Africa/Douala";
  if (!cron.validate(expression)) throw new Error("DAILY_SUMMARY_CRON is not a valid cron expression.");
  return cron.schedule(expression, () => {
    runDailySalesSummary().catch((error) => console.error("Daily sales summary job failed.", error.message));
  }, { timezone });
}
