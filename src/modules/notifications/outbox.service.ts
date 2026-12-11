import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { safeJsonParse } from "@/lib/utils";

type DbClient = Prisma.TransactionClient | typeof prisma;

export interface NotificationOutboxPayload {
  userId: string;
  notificationType: string;
  title: string;
  body: string;
  linkUrl?: string;
  emailTo?: string;
  emailSubject?: string;
  emailBody?: string;
}

export async function enqueueOutboxEvent(
  db: DbClient,
  eventType: string,
  payload: NotificationOutboxPayload | Record<string, unknown>
) {
  return db.outboxEvent.create({
    data: {
      eventType,
      payloadJson: JSON.stringify(payload),
      status: "PENDING",
    },
  });
}

/**
 * Processes pending outbox events into durable in-app Notifications and async emails.
 * Can be called immediately after a transaction or by a background worker.
 */
export async function processPendingOutboxEvents(limit: number = 25): Promise<number> {
  const pending = await prisma.outboxEvent.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  let processedCount = 0;
  for (const event of pending) {
    const claim = await prisma.outboxEvent.updateMany({
      where: { id: event.id, status: "PENDING" },
      data: { status: "PROCESSING" },
    });
    if (claim.count !== 1) continue;

    try {
      const payload = safeJsonParse<NotificationOutboxPayload>(event.payloadJson, {
        userId: "",
        notificationType: event.eventType,
        title: "Marketplace update",
        body: "You have a new update.",
      });

      if (payload.userId) {
        await prisma.notification.create({
          data: {
            userId: payload.userId,
            type: payload.notificationType || event.eventType,
            title: payload.title,
            body: payload.body,
            linkUrl: payload.linkUrl ?? null,
          },
        });
      }

      if (payload.emailTo && payload.emailSubject && payload.emailBody) {
        await sendEmail({
          to: payload.emailTo,
          subject: payload.emailSubject,
          text: payload.emailBody,
        });
      }

      await prisma.outboxEvent.updateMany({
        where: { id: event.id },
        data: {
          status: "PROCESSED",
          attempts: { increment: 1 },
          processedAt: new Date(),
        },
      });
      processedCount += 1;
    } catch {
      await prisma.outboxEvent.updateMany({
        where: { id: event.id },
        data: {
          status: event.attempts + 1 >= 5 ? "FAILED" : "PENDING",
          attempts: { increment: 1 },
        },
      });
    }
  }

  return processedCount;
}
