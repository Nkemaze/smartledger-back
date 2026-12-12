import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";

export async function getBusiness(businessId) {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    include: { subscription: true },
  });
  if (!business) {
    throw new HttpError(404, "BUSINESS_NOT_FOUND", "Business was not found.");
  }
  return business;
}

export async function updateBusiness(businessId, input) {
  await getBusiness(businessId);
  return prisma.business.update({
    where: { id: businessId },
    data: input,
    include: { subscription: true },
  });
}
