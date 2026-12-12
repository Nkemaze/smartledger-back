import { prisma } from "../../config/prisma.js";
import { HttpError } from "../../utils/http-error.js";

export async function listNotifications(businessId, filters) {
  const where = { businessId, ...(filters.unread ? { isRead: false } : {}) };
  const skip = (filters.page - 1) * filters.limit;
  const [total, data] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip, take: filters.limit }),
  ]);
  return { data, pagination: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
}

export async function unreadCount(businessId) {
  return prisma.notification.count({ where: { businessId, isRead: false } });
}

export async function markAsRead(businessId, notificationId) {
  const updated = await prisma.notification.updateMany({
    where: { id: notificationId, businessId },
    data: { isRead: true },
  });
  if (!updated.count) throw new HttpError(404, "NOTIFICATION_NOT_FOUND", "Notification was not found.");
  return prisma.notification.findFirst({ where: { id: notificationId, businessId } });
}

export async function markAllAsRead(businessId) {
  return prisma.notification.updateMany({ where: { businessId, isRead: false }, data: { isRead: true } });
}
