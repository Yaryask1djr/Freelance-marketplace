import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";

export async function listUserNotifications(userId: string, limit: number = 30) {
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.notification.count({
      where: { userId, readAt: null },
    }),
  ]);

  return { items, unreadCount };
}

export async function markNotificationRead(userId: string, notificationId: string) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });
  if (!existing) {
    throw new AppError("NOT_FOUND", "Notification not found.");
  }
  if (existing.userId !== userId) {
    throw new AppError("FORBIDDEN", "You do not have access to this notification.");
  }
  return prisma.notification.update({
    where: { id: notificationId },
    data: { readAt: existing.readAt ?? new Date() },
  });
}

export async function markAllNotificationsRead(userId: string) {
  await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
}
