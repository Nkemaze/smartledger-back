import { prisma } from "../../config/prisma.js";
import { getTotals } from "../transactions/transactions.service.js";

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function recentMonths(count) {
  const now = new Date();
  return Array.from({ length: count }, (_, index) => new Date(now.getFullYear(), now.getMonth() - count + index + 1, 1));
}

function csvValue(value) {
  let text = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export async function getDashboard(businessId) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const [totals, currentMonth, income, expenses, products, bestSellers, recentTransactions, receivables, payables] = await Promise.all([
    getTotals(businessId),
    getTotals(businessId, monthStart.toISOString()),
    prisma.transaction.findMany({
      where: { businessId, type: "INCOME", occurredAt: { gte: sixMonthsAgo } },
      select: { occurredAt: true, amount: true },
    }),
    prisma.transaction.groupBy({ by: ["category"], where: { businessId, type: "EXPENSE" }, _sum: { amount: true } }),
    prisma.product.findMany({ where: { businessId }, select: { id: true, name: true, stockQuantity: true, reorderThreshold: true, unitPrice: true } }),
    prisma.transactionItem.groupBy({
      by: ["productId"],
      where: { transaction: { businessId, type: "INCOME" } },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 5,
    }),
    prisma.transaction.findMany({
      where: { businessId },
      include: { customer: { select: { id: true, name: true } } },
      orderBy: { occurredAt: "desc" },
      take: 8,
    }),
    prisma.customer.aggregate({ where: { businessId }, _sum: { balance: true } }),
    prisma.supplier.aggregate({ where: { businessId }, _sum: { balance: true } }),
  ]);

  const revenueByMonth = new Map();
  for (const transaction of income) {
    const key = monthKey(transaction.occurredAt);
    revenueByMonth.set(key, (revenueByMonth.get(key) ?? 0) + Number(transaction.amount));
  }
  const productById = new Map(products.map((product) => [product.id, product]));
  const topProducts = bestSellers.map((row) => {
    const product = productById.get(row.productId);
    return {
      productId: row.productId,
      name: product?.name ?? null,
      quantitySold: Number(row._sum.quantity ?? 0),
      revenue: Number(row._sum.quantity ?? 0) * Number(product?.unitPrice ?? 0),
    };
  });
  const lowStockProducts = products.filter((product) => product.stockQuantity <= product.reorderThreshold);
  const inventoryValue = products.reduce((sum, product) => sum + Number(product.unitPrice) * product.stockQuantity, 0);

  return {
    totals,
    currentMonth: { revenue: currentMonth.revenue, expenses: currentMonth.expenses, profit: currentMonth.profit },
    salesTrend: recentMonths(6).map((month) => ({ period: monthKey(month), revenue: revenueByMonth.get(monthKey(month)) ?? 0 })),
    expenseShare: expenses.map((item) => ({ category: item.category, amount: Number(item._sum.amount ?? 0) })),
    lowStockProducts,
    topProducts,
    recentTransactions,
    inventory: { products: products.length, totalValue: inventoryValue, lowStockCount: lowStockProducts.length },
    receivables: Number(receivables._sum.balance ?? 0),
    payables: Number(payables._sum.balance ?? 0),
  };
}

export async function getPnl(businessId, { from, to }) {
  const occurredAt = from || to ? { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) } : undefined;
  const [revenue, expenses, vatCollected, vatPaid] = await Promise.all([
    prisma.transaction.aggregate({ where: { businessId, type: "INCOME", occurredAt }, _sum: { amount: true } }),
    prisma.transaction.groupBy({ by: ["category"], where: { businessId, type: "EXPENSE", occurredAt }, _sum: { amount: true } }),
    prisma.transaction.aggregate({ where: { businessId, type: "INCOME", occurredAt }, _sum: { vatAmount: true } }),
    prisma.transaction.aggregate({ where: { businessId, type: "EXPENSE", occurredAt }, _sum: { vatAmount: true } }),
  ]);
  const totalRevenue = Number(revenue._sum.amount ?? 0);
  const expenseBreakdown = expenses.map((item) => ({ category: item.category, amount: Number(item._sum.amount ?? 0) }));
  const totalExpenses = expenseBreakdown.reduce((sum, item) => sum + item.amount, 0);
  const collected = Number(vatCollected._sum.vatAmount ?? 0);
  const paid = Number(vatPaid._sum.vatAmount ?? 0);
  return {
    revenue: totalRevenue,
    expenseBreakdown,
    totalExpenses,
    grossProfit: totalRevenue - totalExpenses,
    vatCollected: collected,
    vatPaid: paid,
    netProfit: totalRevenue - totalExpenses - (collected - paid),
  };
}

export async function getBalanceSheet(businessId) {
  const [income, expenses, products, customers, suppliers, vatIn, vatOut] = await Promise.all([
    prisma.transaction.aggregate({ where: { businessId, type: "INCOME" }, _sum: { amount: true } }),
    prisma.transaction.aggregate({ where: { businessId, type: "EXPENSE" }, _sum: { amount: true } }),
    prisma.product.findMany({ where: { businessId }, select: { unitPrice: true, stockQuantity: true } }),
    prisma.customer.aggregate({ where: { businessId }, _sum: { balance: true } }),
    prisma.supplier.aggregate({ where: { businessId }, _sum: { balance: true } }),
    prisma.transaction.aggregate({ where: { businessId, type: "INCOME" }, _sum: { vatAmount: true } }),
    prisma.transaction.aggregate({ where: { businessId, type: "EXPENSE" }, _sum: { vatAmount: true } }),
  ]);
  const cash = Number(income._sum.amount ?? 0) - Number(expenses._sum.amount ?? 0);
  const inventory = products.reduce((sum, product) => sum + Number(product.unitPrice) * product.stockQuantity, 0);
  const receivables = Number(customers._sum.balance ?? 0);
  const payables = Number(suppliers._sum.balance ?? 0);
  const vatOwed = Number(vatIn._sum.vatAmount ?? 0) - Number(vatOut._sum.vatAmount ?? 0);
  const assets = cash + inventory + receivables;
  const liabilities = payables + vatOwed;
  return {
    assets: { cash, inventory, receivables, total: assets },
    liabilities: { payables, vatOwed, total: liabilities },
    equity: assets - liabilities,
  };
}

export async function exportTransactionsCsv(businessId) {
  const transactions = await prisma.transaction.findMany({
    where: { businessId },
    include: { customer: { select: { name: true } } },
    orderBy: { occurredAt: "desc" },
  });
  const header = ["id", "date", "type", "category", "amount", "description", "customer", "vatAmount"];
  const rows = transactions.map((item) => [
    item.id,
    item.occurredAt.toISOString(),
    item.type,
    item.category,
    item.amount,
    item.description,
    item.customer?.name,
    item.vatAmount,
  ]);
  return [header, ...rows].map((row) => row.map(csvValue).join(",")).join("\r\n");
}
