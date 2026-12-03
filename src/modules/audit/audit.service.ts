import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type DbClient = Prisma.TransactionClient | typeof prisma;

export async function writeAuditLog(
  db: DbClient,
  params: {
    actorId?: string | null;
    action: string;
    targetType: string;
    targetId: string;
    metadata?: Record<string, unknown>;
  }
) {
  return db.auditLog.create({
    data: {
      actorId: params.actorId ?? null,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      metadataJson: params.metadata ? JSON.stringify(params.metadata) : null,
    },
  });
}
