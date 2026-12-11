import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { SessionActor, hasRole } from "@/modules/auth/policies";
import { writeAuditLog } from "@/modules/audit/audit.service";
import {
  enqueueOutboxEvent,
  processPendingOutboxEvents,
} from "@/modules/notifications/outbox.service";

export const createMilestoneSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(1500).optional().nullable(),
  amountMinor: z.number().int().positive(),
  dueDate: z.string().datetime().optional().nullable(),
});

export const submitDeliverableSchema = z.object({
  notes: z.string().trim().min(5).max(4000),
  attachmentKeys: z.array(z.string()).max(5).optional(),
});

export const reviewMilestoneSchema = z.object({
  decision: z.enum(["APPROVE", "REQUEST_REVISION"]),
  feedback: z.string().trim().max(2000).optional(),
});

async function loadAuthorizedContract(actor: SessionActor, contractId: string) {
  const contract = await prisma.contract.findUnique({
    where: { id: contractId },
    include: {
      project: true,
      client: { select: { id: true, name: true, email: true } },
      freelancer: { select: { id: true, name: true, email: true } },
      milestones: {
        orderBy: { orderIndex: "asc" },
        include: {
          deliverables: { orderBy: { version: "desc" } },
          payments: { orderBy: { createdAt: "desc" } },
        },
      },
      reviews: true,
      disputes: {
        orderBy: { createdAt: "desc" },
        include: {
          evidence: { orderBy: { createdAt: "asc" } },
        },
      },
      conversations: { select: { id: true } },
    },
  });

  if (!contract) throw new AppError("NOT_FOUND", "Contract not found.");
  const isParticipant =
    contract.clientId === actor.id || contract.freelancerId === actor.id;
  const isStaff = hasRole(actor, "ADMIN") || hasRole(actor, "SUPPORT");

  if (!isParticipant && !isStaff) {
    throw new AppError("FORBIDDEN", "You do not have access to this contract.");
  }

  return contract;
}

export async function getContractForActor(actor: SessionActor, contractId: string) {
  return loadAuthorizedContract(actor, contractId);
}

export async function listContractsForActor(actor: SessionActor) {
  return prisma.contract.findMany({
    where: {
      OR: [{ clientId: actor.id }, { freelancerId: actor.id }],
    },
    orderBy: { updatedAt: "desc" },
    include: {
      client: { select: { id: true, name: true } },
      freelancer: { select: { id: true, name: true } },
      milestones: { orderBy: { orderIndex: "asc" } },
    },
  });
}

export async function addMilestoneToContract(
  actor: SessionActor,
  contractId: string,
  input: z.infer<typeof createMilestoneSchema>
) {
  const contract = await loadAuthorizedContract(actor, contractId);
  if (contract.clientId !== actor.id) {
    throw new AppError("FORBIDDEN", "Only the contract client can add milestones.");
  }
  if (contract.status !== "ACTIVE") {
    throw new AppError("CONFLICT", "Milestones can only be added to active contracts.");
  }

  const data = createMilestoneSchema.parse(input);
  const nextOrder =
    contract.milestones.reduce((max, m) => Math.max(max, m.orderIndex), 0) + 1;

  return prisma.$transaction(async (tx) => {
    const milestone = await tx.milestone.create({
      data: {
        contractId,
        title: data.title,
        description: data.description || null,
        amountMinor: data.amountMinor,
        currency: contract.currency,
        orderIndex: nextOrder,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        status: "PENDING",
      },
    });

    await tx.contract.update({
      where: { id: contractId },
      data: { totalAmountMinor: { increment: data.amountMinor } },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "MILESTONE_CREATED",
      targetType: "Milestone",
      targetId: milestone.id,
      metadata: { contractId },
    });

    return milestone;
  });
}

export async function startMilestoneWork(actor: SessionActor, milestoneId: string) {
  const milestone = await prisma.milestone.findUnique({
    where: { id: milestoneId },
    include: { contract: true },
  });
  if (!milestone) throw new AppError("NOT_FOUND", "Milestone not found.");
  if (milestone.contract.freelancerId !== actor.id) {
    throw new AppError("FORBIDDEN", "Only the contracted freelancer can start work.");
  }
  if (milestone.contract.status !== "ACTIVE") {
    throw new AppError("CONFLICT", "Contract is not active.");
  }
  if (!["PENDING", "FUNDED", "REVISION_REQUESTED"].includes(milestone.status)) {
    throw new AppError(
      "CONFLICT",
      `Cannot start work on milestone in status ${milestone.status}.`
    );
  }

  return prisma.milestone.update({
    where: { id: milestoneId },
    data: { status: "IN_PROGRESS" },
  });
}

export async function submitMilestoneDeliverable(
  actor: SessionActor,
  milestoneId: string,
  input: z.infer<typeof submitDeliverableSchema>
) {
  const data = submitDeliverableSchema.parse(input);
  const milestone = await prisma.milestone.findUnique({
    where: { id: milestoneId },
    include: {
      contract: {
        include: { client: { select: { id: true, email: true } } },
      },
      deliverables: { select: { version: true } },
    },
  });

  if (!milestone) throw new AppError("NOT_FOUND", "Milestone not found.");
  if (milestone.contract.freelancerId !== actor.id) {
    throw new AppError(
      "FORBIDDEN",
      "Only the contracted freelancer can submit deliverables."
    );
  }
  if (milestone.contract.status !== "ACTIVE") {
    throw new AppError("CONFLICT", "Contract is not active.");
  }
  if (!["PENDING", "FUNDED", "IN_PROGRESS", "REVISION_REQUESTED"].includes(milestone.status)) {
    throw new AppError(
      "CONFLICT",
      `Milestone in status ${milestone.status} cannot accept submissions.`
    );
  }

  const nextVersion =
    milestone.deliverables.reduce((max, d) => Math.max(max, d.version), 0) + 1;

  const result = await prisma.$transaction(async (tx) => {
    const deliverable = await tx.deliverable.create({
      data: {
        milestoneId,
        submittedById: actor.id,
        notes: data.notes,
        attachmentKeysJson: data.attachmentKeys
          ? JSON.stringify(data.attachmentKeys)
          : null,
        version: nextVersion,
      },
    });

    const updatedMilestone = await tx.milestone.update({
      where: { id: milestoneId },
      data: { status: "SUBMITTED" },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "DELIVERABLE_SUBMITTED",
      targetType: "Milestone",
      targetId: milestoneId,
      metadata: { version: nextVersion, contractId: milestone.contractId },
    });

    await enqueueOutboxEvent(tx, "DELIVERABLE_SUBMITTED", {
      userId: milestone.contract.clientId,
      notificationType: "MILESTONE",
      title: `Deliverable submitted: "${milestone.title}"`,
      body: "A freelancer submitted work for your review.",
      linkUrl: `/contracts/${milestone.contractId}`,
      emailTo: milestone.contract.client.email,
      emailSubject: `Milestone ready for review: ${milestone.title}`,
      emailBody: `Please review deliverable v${nextVersion} in your contract workspace.`,
    });

    return { deliverable, milestone: updatedMilestone };
  });

  await processPendingOutboxEvents();
  return result;
}

export async function reviewSubmittedMilestone(
  actor: SessionActor,
  milestoneId: string,
  input: z.infer<typeof reviewMilestoneSchema>
) {
  const data = reviewMilestoneSchema.parse(input);
  const milestone = await prisma.milestone.findUnique({
    where: { id: milestoneId },
    include: {
      contract: {
        include: {
          freelancer: { select: { id: true, email: true } },
          milestones: true,
        },
      },
    },
  });

  if (!milestone) throw new AppError("NOT_FOUND", "Milestone not found.");
  if (milestone.contract.clientId !== actor.id) {
    throw new AppError(
      "FORBIDDEN",
      "Only the contract client can approve or request revisions."
    );
  }
  if (milestone.contract.status !== "ACTIVE") {
    throw new AppError("CONFLICT", "Contract is not active.");
  }
  if (milestone.status !== "SUBMITTED") {
    throw new AppError(
      "CONFLICT",
      "Only submitted milestones can be reviewed."
    );
  }

  const nextStatus =
    data.decision === "APPROVE" ? "APPROVED" : "REVISION_REQUESTED";

  const updated = await prisma.$transaction(async (tx) => {
    const ms = await tx.milestone.update({
      where: { id: milestoneId },
      data: { status: nextStatus },
    });

    if (data.decision === "APPROVE") {
      // Mark any verified payment on this milestone as eligible for release
      await tx.payment.updateMany({
        where: {
          milestoneId,
          status: "FUNDS_RECORDED",
        },
        data: { status: "ELIGIBLE_FOR_RELEASE" },
      });

      // Check if all non-cancelled milestones are approved/released
      const otherOpen = milestone.contract.milestones.filter(
        (m) =>
          m.id !== milestoneId &&
          !["APPROVED", "RELEASED", "CANCELLED"].includes(m.status)
      );
      if (otherOpen.length === 0) {
        await tx.contract.update({
          where: { id: milestone.contractId },
          data: { status: "COMPLETED", completedAt: new Date() },
        });
        await tx.project.update({
          where: { id: milestone.contract.projectId },
          data: { status: "COMPLETED" },
        });
      }
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action:
        data.decision === "APPROVE"
          ? "MILESTONE_APPROVED"
          : "MILESTONE_REVISION_REQUESTED",
      targetType: "Milestone",
      targetId: milestoneId,
      metadata: { feedback: data.feedback ?? null },
    });

    await enqueueOutboxEvent(tx, "MILESTONE_REVIEWED", {
      userId: milestone.contract.freelancerId,
      notificationType: "MILESTONE",
      title:
        data.decision === "APPROVE"
          ? `Milestone approved: "${milestone.title}"`
          : `Revision requested: "${milestone.title}"`,
      body:
        data.decision === "APPROVE"
          ? "The client approved your milestone submission."
          : data.feedback || "The client requested changes on your deliverable.",
      linkUrl: `/contracts/${milestone.contractId}`,
      emailTo: milestone.contract.freelancer.email,
      emailSubject: `Milestone update: ${milestone.title}`,
      emailBody: `Milestone status updated to ${nextStatus}.`,
    });

    return ms;
  });

  await processPendingOutboxEvents();
  return updated;
}
