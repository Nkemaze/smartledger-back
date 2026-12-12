import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";

function pageInfo({ page, limit }, total) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}

export async function listCustomers(businessId, filters) {
  const where = {
    businessId,
    ...(filters.search ? { name: { contains: filters.search, mode: "insensitive" } } : {}),
  };
  const skip = (filters.page - 1) * filters.limit;
  const [total, data] = await Promise.all([
    prisma.customer.count({ where }),
    prisma.customer.findMany({ where, orderBy: { name: "asc" }, skip, take: filters.limit }),
  ]);
  return { data, pagination: pageInfo(filters, total) };
}

export async function getCustomer(businessId, customerId) {
  const customer = await prisma.customer.findFirst({ where: { id: customerId, businessId } });
  if (!customer) throw new HttpError(404, "CUSTOMER_NOT_FOUND", "Customer was not found.");
  return customer;
}

export async function createCustomer(businessId, input) {
  return prisma.customer.create({ data: { businessId, ...input } });
}

export async function updateCustomer(businessId, customerId, input) {
  await getCustomer(businessId, customerId);
  return prisma.customer.update({ where: { id: customerId }, data: input });
}

export async function deleteCustomer(businessId, customerId) {
  await getCustomer(businessId, customerId);
  await prisma.customer.delete({ where: { id: customerId } });
}
