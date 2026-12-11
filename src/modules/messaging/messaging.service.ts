import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { enforceRateLimitAsync } from "@/lib/rate-limit";
import { publishRedisMessage } from "@/lib/redis";
import { createSignedFileUrl } from "@/lib/storage";
import { SessionActor } from "@/modules/auth/policies";
import {
  enqueueOutboxEvent,
  processPendingOutboxEvents,
} from "@/modules/notifications/outbox.service";

export const createConversationSchema = z.object({
  participantId: z.string().min(1),
  projectId: z.string().optional().nullable(),
  contractId: z.string().optional().nullable(),
  title: z.string().trim().max(120).optional().nullable(),
});

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  attachmentKey: z.string().optional().nullable(),
});

export async function listUserConversations(userId: string) {
  const memberships = await prisma.conversationMember.findMany({
    where: { userId },
    include: {
      conversation: {
        include: {
          project: { select: { id: true, title: true } },
          contract: { select: { id: true, title: true } },
          members: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
          messages: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      },
    },
    orderBy: { conversation: { updatedAt: "desc" } },
  });

  if (memberships.length === 0) return [];

  // Fetch incoming messages across all joined conversations in a single batched query
  const convIds = memberships.map((m) => m.conversationId);
  const incomingMessages = await prisma.message.findMany({
    where: {
      conversationId: { in: convIds },
      senderId: { not: userId },
    },
    select: {
      conversationId: true,
      createdAt: true,
    },
  });

  const lastReadByConv = new Map(
    memberships.map((m) => [m.conversationId, m.lastReadAt])
  );
  const unreadByConv = new Map<string, number>();
  for (const msg of incomingMessages) {
    const lastRead = lastReadByConv.get(msg.conversationId);
    if (!lastRead || msg.createdAt > lastRead) {
      unreadByConv.set(
        msg.conversationId,
        (unreadByConv.get(msg.conversationId) ?? 0) + 1
      );
    }
  }

  return memberships.map((m) => ({
    ...m.conversation,
    unreadCount: unreadByConv.get(m.conversationId) ?? 0,
    lastReadAt: m.lastReadAt,
  }));
}

export async function createOrFindConversation(
  actor: SessionActor,
  input: z.infer<typeof createConversationSchema>
) {
  const data = createConversationSchema.parse(input);
  if (data.participantId === actor.id) {
    throw new AppError("VALIDATION_ERROR", "Cannot start a conversation with yourself.");
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: data.participantId },
  });
  if (!targetUser || targetUser.status === "SUSPENDED") {
    throw new AppError("NOT_FOUND", "Recipient user not found.");
  }

  if (data.contractId) {
    const contract = await prisma.contract.findUnique({
      where: { id: data.contractId },
    });
    if (
      !contract ||
      (contract.clientId !== actor.id && contract.freelancerId !== actor.id)
    ) {
      throw new AppError("FORBIDDEN", "You are not a participant of this contract.");
    }
  }

  // Check for existing direct conversation for same contract or pair
  const existing = await prisma.conversation.findFirst({
    where: {
      ...(data.contractId ? { contractId: data.contractId } : {}),
      ...(data.projectId ? { projectId: data.projectId } : {}),
      AND: [
        { members: { some: { userId: actor.id } } },
        { members: { some: { userId: data.participantId } } },
      ],
    },
    include: {
      members: { include: { user: { select: { id: true, name: true } } } },
    },
  });

  if (existing) return existing;

  return prisma.conversation.create({
    data: {
      projectId: data.projectId ?? null,
      contractId: data.contractId ?? null,
      title: data.title ?? null,
      members: {
        create: [{ userId: actor.id }, { userId: data.participantId }],
      },
    },
    include: {
      members: { include: { user: { select: { id: true, name: true } } } },
    },
  });
}

export async function getConversationMessages(
  actor: SessionActor,
  conversationId: string
) {
  const membership = await prisma.conversationMember.findUnique({
    where: {
      conversationId_userId: { conversationId, userId: actor.id },
    },
  });
  if (!membership) {
    throw new AppError("FORBIDDEN", "You are not a member of this conversation.");
  }

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      project: { select: { id: true, title: true } },
      contract: { select: { id: true, title: true } },
      members: {
        include: { user: { select: { id: true, name: true } } },
      },
      messages: {
        orderBy: { createdAt: "asc" },
        include: {
          sender: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!conversation) throw new AppError("NOT_FOUND", "Conversation not found.");

  await prisma.conversationMember.update({
    where: { id: membership.id },
    data: { lastReadAt: new Date() },
  });

  return {
    ...conversation,
    messages: conversation.messages.map((m) => ({
      ...m,
      attachmentUrl: m.attachmentKey
        ? createSignedFileUrl(m.attachmentKey, 600)
        : null,
    })),
  };
}

export async function sendPersistedMessage(
  actor: SessionActor,
  conversationId: string,
  input: z.infer<typeof sendMessageSchema>
) {
  await enforceRateLimitAsync(`msg:${actor.id}`, 30, 60_000);
  const data = sendMessageSchema.parse(input);

  const membership = await prisma.conversationMember.findUnique({
    where: {
      conversationId_userId: { conversationId, userId: actor.id },
    },
  });
  if (!membership) {
    throw new AppError("FORBIDDEN", "You are not a member of this conversation.");
  }

  const otherMembers = await prisma.conversationMember.findMany({
    where: { conversationId, userId: { not: actor.id } },
  });

  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: {
        conversationId,
        senderId: actor.id,
        body: data.body,
        attachmentKey: data.attachmentKey ?? null,
      },
      include: {
        sender: { select: { id: true, name: true } },
      },
    });

    await tx.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    await tx.conversationMember.update({
      where: { id: membership.id },
      data: { lastReadAt: new Date() },
    });

    for (const member of otherMembers) {
      await enqueueOutboxEvent(tx, "NEW_MESSAGE", {
        userId: member.userId,
        notificationType: "MESSAGE",
        title: `New message from ${actor.name ?? "Marketplace user"}`,
        body: "You have a new message in your inbox.",
        linkUrl: `/messages?conversationId=${conversationId}`,
      });
    }

    return created;
  });

  await processPendingOutboxEvents();

  const messageWithUrl = {
    ...message,
    attachmentUrl: message.attachmentKey
      ? createSignedFileUrl(message.attachmentKey, 600)
      : null,
  };

  // Fan out real-time message event via Redis pub/sub or internal socket bridge
  const published = await publishRedisMessage("fm:chat", {
    conversationId,
    message: messageWithUrl,
  });
  if (!published) {
    const socketUrl =
      process.env.SOCKET_INTERNAL_URL ||
      process.env.NEXT_PUBLIC_SOCKET_URL ||
      `http://127.0.0.1:${process.env.SOCKET_PORT ?? "4000"}`;
    const internalSecret = process.env.SOCKET_INTERNAL_SECRET;
    if (internalSecret) {
      fetch(`${socketUrl}/internal/broadcast`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-internal-secret": internalSecret,
        },
        body: JSON.stringify({ conversationId, message: messageWithUrl }),
      }).catch(() => {});
    }
  }

  return messageWithUrl;
}
