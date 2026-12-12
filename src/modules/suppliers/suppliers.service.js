import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";

function pageInfo({ page, limit }, total) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}

export async function listSuppliers(businessId, filters) {
  const where = {
    businessId,
    ...(filters.search ? { name: { contains: filters.search, mode: "insensitive" } } : {}),
  };
  const skip = (filters.page - 1) * filters.limit;
  const [total, data] = await Promise.all([
    prisma.supplier.count({ where }),
    prisma.supplier.findMany({ where, orderBy: { name: "asc" }, skip, take: filters.limit }),
  ]);
  return { data, pagination: pageInfo(filters, total) };
}

export async function getSupplier(businessId, supplierId) {
  const supplier = await prisma.supplier.findFirst({ where: { id: supplierId, businessId } });
  if (!supplier) throw new HttpError(404, "SUPPLIER_NOT_FOUND", "Supplier was not found.");
  return supplier;
}

export async function createSupplier(businessId, input) {
  return prisma.supplier.create({ data: { businessId, ...input } });
}

export async function updateSupplier(businessId, supplierId, input) {
  await getSupplier(businessId, supplierId);
  return prisma.supplier.update({ where: { id: supplierId }, data: input });
}

export async function deleteSupplier(businessId, supplierId) {
  await getSupplier(businessId, supplierId);
  await prisma.supplier.delete({ where: { id: supplierId } });
}
