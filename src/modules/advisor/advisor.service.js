import { prisma } from "../../config/prisma.js";
import { getTotals } from "../transactions/transactions.service.js";

export async function getInsights(businessId) {
  const [business, totals, products, bestSeller, filings, receivableAgg, payableAgg] = await Promise.all([
    prisma.business.findUnique({ where: { id: businessId }, select: { currency: true } }),
    getTotals(businessId),
    prisma.product.findMany({ where: { businessId }, orderBy: { stockQuantity: "asc" } }),
    prisma.transactionItem.groupBy({
      by: ["productId"],
      where: { transaction: { businessId, type: "INCOME" } },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
    }),
    prisma.taxFiling.findMany({ where: { businessId, status: { in: ["DRAFT", "SUBMITTED"] } }, orderBy: { dueDate: "asc" } }),
    prisma.customer.aggregate({ where: { businessId }, _sum: { balance: true } }),
    prisma.supplier.aggregate({ where: { businessId }, _sum: { balance: true } }),
  ]);
  const currency = business?.currency ?? "XAF";
  const insights = [];

  for (const product of products) {
    if (product.stockQuantity <= product.reorderThreshold) {
      insights.push({
        id: `stock-${product.id}`,
        type: "low_stock",
        severity: product.stockQuantity === 0 ? "critical" : "warning",
        title: product.stockQuantity === 0 ? `${product.name} is out of stock` : `${product.name} is running low`,
        message: `${product.stockQuantity} units remain; reorder threshold is ${product.reorderThreshold}.`,
        recommendation: "Review stock and reorder if demand is expected.",
      });
    }
  }
  if (totals.profit < 0) {
    insights.push({ id: "negative-profit", type: "cashflow", severity: "critical", title: "Expenses exceed income", message: `Current profit is ${totals.profit.toLocaleString()} ${currency}.`, recommendation: "Review recent expenses and sales." });
  } else if (totals.revenue > 0 && totals.expenses / totals.revenue > 0.8) {
    insights.push({ id: "thin-margin", type: "cashflow", severity: "warning", title: "Profit margin is tight", message: "Expenses are more than 80% of revenue.", recommendation: "Review recurring costs and pricing." });
  }
  if (bestSeller[0]) {
    const product = products.find((entry) => entry.id === bestSeller[0].productId);
    insights.push({ id: `best-seller-${bestSeller[0].productId}`, type: "sales", severity: "info", title: `${product?.name ?? "A product"} is a top seller`, message: `${bestSeller[0]._sum.quantity ?? 0} units sold.`, recommendation: "Consider maintaining enough stock." });
  }
  const soldProductIds = new Set(bestSeller.map((entry) => entry.productId));
  const noSales = products.filter((product) => product.stockQuantity > 0 && !soldProductIds.has(product.id)).slice(0, 3);
  if (noSales.length) {
    insights.push({ id: "products-no-sales", type: "inventory", severity: "info", title: "Some items have no sales recorded", message: noSales.map((product) => product.name).join(", "), recommendation: "Check whether these products need promotion or updated records." });
  }
  const dueFiling = filings.find((filing) => filing.dueDate && filing.dueDate.getTime() >= Date.now() && filing.dueDate.getTime() - Date.now() < 14 * 86_400_000);
  if (dueFiling) {
    insights.push({ id: `tax-${dueFiling.id}`, type: "tax", severity: "warning", title: `VAT filing ${dueFiling.period} is due soon`, message: `Filing status: ${dueFiling.status}.`, recommendation: "Review and submit before the due date." });
  }
  const receivables = Number(receivableAgg._sum.balance ?? 0);
  const payables = Number(payableAgg._sum.balance ?? 0);
  if (receivables > 0) insights.push({ id: "receivables", type: "cashflow", severity: "info", title: `Customers owe ${receivables.toLocaleString()} ${currency}`, message: "Outstanding balances may affect cash available.", recommendation: "Review customer balances and follow up." });
  if (payables > 0) insights.push({ id: "payables", type: "cashflow", severity: "info", title: `Supplier balances total ${payables.toLocaleString()} ${currency}`, message: "Track upcoming supplier payments.", recommendation: "Plan payments against expected cash flow." });

  return { insights };
}

export async function chat(businessId, message) {
  const [business, totals, { insights }] = await Promise.all([
    prisma.business.findUnique({ where: { id: businessId }, select: { name: true, currency: true } }),
    getTotals(businessId),
    getInsights(businessId),
  ]);
  const currency = business?.currency ?? "XAF";
  const lines = [
    `Business snapshot for ${business?.name ?? "your business"}:`,
    `Revenue: ${totals.revenue.toLocaleString()} ${currency}`,
    `Expenses: ${totals.expenses.toLocaleString()} ${currency}`,
    `Profit: ${totals.profit.toLocaleString()} ${currency}`,
    `Transactions: ${totals.transactionCount}`,
  ];
  if (insights.length) {
    lines.push("Current insights:", ...insights.slice(0, 5).map((insight) => `- ${insight.title}: ${insight.recommendation}`));
  } else {
    lines.push("There are no current alerts based on the recorded data.");
  }
  lines.push("This is an offline, rule-based summary; hosted AI integration is optional and not enabled in this phase.");
  return { reply: lines.join("\n"), source: "offline" };
}
