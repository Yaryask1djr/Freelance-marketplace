import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { REPORT_TARGETS } from "@/lib/constants";
import { SessionActor, requireStaff } from "@/modules/auth/policies";
import { writeAuditLog } from "@/modules/audit/audit.service";

export const createReportSchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.string().min(1),
  reason: z.string().trim().min(3).max(120),
  details: z.string().trim().min(10).max(2000),
});

export const handleReportSchema = z.object({
  status: z.enum(["REVIEWING", "ACTIONED", "DISMISSED"]),
  resolutionNotes: z.string().trim().min(3).max(2000),
});

export async function submitReport(
  actor: SessionActor,
  input: z.infer<typeof createReportSchema>
) {
  const data = createReportSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const report = await tx.report.create({
      data: {
        reporterId: actor.id,
        targetType: data.targetType,
        targetId: data.targetId,
        reason: data.reason,
        details: data.details,
        status: "OPEN",
      },
    });
    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "REPORT_SUBMITTED",
      targetType: "Report",
      targetId: report.id,
      metadata: { targetType: data.targetType, targetId: data.targetId },
    });
    return report;
  });
}

export async function updateReportStatus(
  actor: SessionActor,
  reportId: string,
  input: z.infer<typeof handleReportSchema>
) {
  requireStaff(actor);
  const data = handleReportSchema.parse(input);

  const existing = await prisma.report.findUnique({ where: { id: reportId } });
  if (!existing) throw new AppError("NOT_FOUND", "Report not found.");

  return prisma.$transaction(async (tx) => {
    const updated = await tx.report.update({
      where: { id: reportId },
      data: {
        status: data.status,
        resolutionNotes: data.resolutionNotes,
        handledById: actor.id,
      },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "REPORT_HANDLED",
      targetType: "Report",
      targetId: reportId,
      metadata: { status: data.status },
    });
    return updated;
  });
}
