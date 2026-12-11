import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { SessionActor, hasRole, requireStaff } from "@/modules/auth/policies";
import { writeAuditLog } from "@/modules/audit/audit.service";
import {
  enqueueOutboxEvent,
  processPendingOutboxEvents,
} from "@/modules/notifications/outbox.service";
import { postRefundLedgerReversal } from "@/modules/payments/payment.service";

export const createDisputeSchema = z.object({
  contractId: z.string().min(1),
  milestoneId: z.string().optional().nullable(),
  reason: z.string().trim().min(5).max(200),
  description: z.string().trim().min(20).max(4000),
});

export const addEvidenceSchema = z.object({
  summary: z.string().trim().min(5).max(2000),
  fileKey: z.string().optional().nullable(),
  fileName: z.string().optional().nullable(),
});

export const resolveDisputeSchema = z.object({
  status: z.enum(["UNDER_REVIEW", "RESOLVED_CLIENT", "RESOLVED_FREELANCER", "RESOLVED_SPLIT", "CLOSED"]),
  resolutionNotes: z.string().trim().min(5).max(3000),
  assignToSelf: z.boolean().optional(),
});

export async function openDispute(
  actor: SessionActor,
  input: z.infer<typeof createDisputeSchema>
) {
  const data = createDisputeSchema.parse(input);
  const contract = await prisma.contract.findUnique({
    where: { id: data.contractId },
  });
  if (!contract) throw new AppError("NOT_FOUND", "Contract not found.");
  if (contract.clientId !== actor.id && contract.freelancerId !== actor.id) {
    throw new AppError("FORBIDDEN", "Only contract participants can open a dispute.");
  }
  if (contract.status === "CANCELLED") {
    throw new AppError("CONFLICT", "Cancelled contracts cannot be disputed.");
  }

  const dispute = await prisma.$transaction(async (tx) => {
    if (data.milestoneId) {
      const milestone = await tx.milestone.findUnique({
        where: { id: data.milestoneId },
      });
      if (!milestone) {
        throw new AppError("NOT_FOUND", "Milestone not found.");
      }
      if (milestone.contractId !== contract.id) {
        throw new AppError(
          "FORBIDDEN",
          "Cannot dispute a milestone belonging to a different contract."
        );
      }
      if (milestone.status === "CANCELLED") {
        throw new AppError("CONFLICT", "Cancelled milestones cannot be disputed.");
      }
    }

    const created = await tx.dispute.create({
      data: {
        contractId: data.contractId,
        milestoneId: data.milestoneId ?? null,
        openedById: actor.id,
        reason: data.reason,
        description: data.description,
        status: "OPEN",
      },
    });

    await tx.contract.update({
      where: { id: contract.id },
      data: { status: "DISPUTED" },
    });

    if (data.milestoneId) {
      await tx.milestone.update({
        where: { id: data.milestoneId },
        data: { status: "DISPUTED" },
      });
      await tx.payment.updateMany({
        where: {
          milestoneId: data.milestoneId,
          status: { in: ["FUNDS_RECORDED", "ELIGIBLE_FOR_RELEASE"] },
        },
        data: { status: "DISPUTED" },
      });
    }

    const otherPartyId =
      contract.clientId === actor.id ? contract.freelancerId : contract.clientId;
    await enqueueOutboxEvent(tx, "DISPUTE_OPENED", {
      userId: otherPartyId,
      notificationType: "DISPUTE",
      title: `Dispute opened on "${contract.title}"`,
      body: `A dispute case was opened (${data.reason}).`,
      linkUrl: `/contracts/${contract.id}`,
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "DISPUTE_OPENED",
      targetType: "Dispute",
      targetId: created.id,
      metadata: { contractId: contract.id, milestoneId: data.milestoneId ?? null },
    });

    return created;
  });

  await processPendingOutboxEvents();
  return dispute;
}

export async function addDisputeEvidence(
  actor: SessionActor,
  disputeId: string,
  input: z.infer<typeof addEvidenceSchema>
) {
  const data = addEvidenceSchema.parse(input);
  const dispute = await prisma.dispute.findUnique({
    where: { id: disputeId },
    include: { contract: true },
  });
  if (!dispute) throw new AppError("NOT_FOUND", "Dispute not found.");

  const isParticipant =
    dispute.contract.clientId === actor.id ||
    dispute.contract.freelancerId === actor.id;
  const isStaff = hasRole(actor, "ADMIN") || hasRole(actor, "SUPPORT");
  if (!isParticipant && !isStaff) {
    throw new AppError("FORBIDDEN", "Not authorised to add evidence to this dispute.");
  }

  return prisma.disputeEvidence.create({
    data: {
      disputeId,
      submittedById: actor.id,
      summary: data.summary,
      fileKey: data.fileKey ?? null,
      fileName: data.fileName ?? null,
    },
  });
}

export async function resolveDisputeAsOfficer(
  actor: SessionActor,
  disputeId: string,
  input: z.infer<typeof resolveDisputeSchema>
) {
  requireStaff(actor);
  const data = resolveDisputeSchema.parse(input);

  const dispute = await prisma.dispute.findUnique({
    where: { id: disputeId },
    include: { contract: true },
  });
  if (!dispute) throw new AppError("NOT_FOUND", "Dispute not found.");
  if (!["OPEN", "UNDER_REVIEW"].includes(dispute.status)) {
    throw new AppError("CONFLICT", "This dispute has already been resolved.");
  }

  const isResolved = [
    "RESOLVED_CLIENT",
    "RESOLVED_FREELANCER",
    "RESOLVED_SPLIT",
    "CLOSED",
  ].includes(data.status);

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.dispute.update({
      where: { id: disputeId },
      data: {
        status: data.status,
        resolutionNotes: data.resolutionNotes,
        assignedOfficerId: data.assignToSelf
          ? actor.id
          : dispute.assignedOfficerId ?? actor.id,
        resolvedAt: isResolved ? new Date() : null,
      },
    });

    if (isResolved) {
      if (dispute.milestoneId && data.status === "RESOLVED_FREELANCER") {
        await tx.milestone.update({
          where: { id: dispute.milestoneId },
          data: { status: "APPROVED" },
        });
        await tx.payment.updateMany({
          where: { milestoneId: dispute.milestoneId, status: "DISPUTED" },
          data: { status: "ELIGIBLE_FOR_RELEASE" },
        });
      } else if (data.status === "RESOLVED_CLIENT") {
        if (dispute.milestoneId) {
          await tx.milestone.update({
            where: { id: dispute.milestoneId },
            data: { status: "CANCELLED" },
          });
          const disputedPayments = await tx.payment.findMany({
            where: { milestoneId: dispute.milestoneId, status: "DISPUTED" },
          });
          for (const pay of disputedPayments) {
            await tx.payment.update({
              where: { id: pay.id },
              data: { status: "REFUNDED" },
            });
            await postRefundLedgerReversal(tx, pay);
          }
        } else {
          // Contract-level client resolution: cancel unreleased milestones and refund held payments
          await tx.milestone.updateMany({
            where: {
              contractId: dispute.contractId,
              status: { in: ["PENDING", "FUNDED", "IN_PROGRESS", "SUBMITTED", "REVISION_REQUESTED", "DISPUTED"] },
            },
            data: { status: "CANCELLED" },
          });
          const heldPayments = await tx.payment.findMany({
            where: {
              contractId: dispute.contractId,
              status: { in: ["FUNDS_RECORDED", "ELIGIBLE_FOR_RELEASE", "DISPUTED"] },
            },
          });
          for (const pay of heldPayments) {
            await tx.payment.update({
              where: { id: pay.id },
              data: { status: "REFUNDED" },
            });
            await postRefundLedgerReversal(tx, pay);
          }
        }
      } else if (
        dispute.milestoneId &&
        (data.status === "CLOSED" || data.status === "RESOLVED_SPLIT")
      ) {
        const hasDeliverable = await tx.deliverable.findFirst({
          where: { milestoneId: dispute.milestoneId },
          select: { id: true },
        });
        const fundedPayment = await tx.payment.findFirst({
          where: { milestoneId: dispute.milestoneId, status: "DISPUTED" },
        });
        if (fundedPayment) {
          await tx.payment.update({
            where: { id: fundedPayment.id },
            data: { status: hasDeliverable ? "ELIGIBLE_FOR_RELEASE" : "FUNDS_RECORDED" },
          });
        }
        await tx.milestone.update({
          where: { id: dispute.milestoneId },
          data: {
            status: hasDeliverable
              ? data.status === "RESOLVED_SPLIT"
                ? "APPROVED"
                : "SUBMITTED"
              : fundedPayment
              ? "FUNDED"
              : "PENDING",
          },
        });
      }

      const milestones = await tx.milestone.findMany({
        where: { contractId: dispute.contractId },
      });
      const allCancelled =
        milestones.length > 0 &&
        milestones.every((m) => m.status === "CANCELLED");
      const allDone =
        milestones.length > 0 &&
        !allCancelled &&
        milestones.every((m) =>
          ["APPROVED", "RELEASED", "CANCELLED"].includes(m.status)
        );

      await tx.contract.update({
        where: { id: dispute.contractId },
        data: {
          status: allCancelled
            ? "CANCELLED"
            : allDone
            ? "COMPLETED"
            : "ACTIVE",
        },
      });
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "DISPUTE_UPDATED",
      targetType: "Dispute",
      targetId: disputeId,
      metadata: { status: data.status },
    });

    for (const userId of [dispute.contract.clientId, dispute.contract.freelancerId]) {
      await enqueueOutboxEvent(tx, "DISPUTE_UPDATED", {
        userId,
        notificationType: "DISPUTE",
        title: `Dispute status updated: ${data.status}`,
        body: data.resolutionNotes,
        linkUrl: `/contracts/${dispute.contractId}`,
      });
    }

    return res;
  });

  await processPendingOutboxEvents();
  return updated;
}
