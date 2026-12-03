import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { SUPPORTED_CURRENCIES } from "@/lib/constants";
import { SessionActor, hasRole, requireRole } from "@/modules/auth/policies";
import { writeAuditLog } from "@/modules/audit/audit.service";
import {
  enqueueOutboxEvent,
  processPendingOutboxEvents,
} from "@/modules/notifications/outbox.service";
import { safeJsonParse } from "@/lib/utils";

const proposedMilestoneSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  amountMinor: z.number().int().positive(),
});

export const createProposalSchema = z.object({
  coverLetter: z.string().trim().min(20).max(5000),
  amountMinor: z.number().int().positive().max(1_000_000_000),
  currency: z.enum(SUPPORTED_CURRENCIES).default("NGN"),
  estimatedDays: z.number().int().min(1).max(365),
  proposedMilestones: z.array(proposedMilestoneSchema).max(10).optional(),
});

export async function submitProposal(
  actor: SessionActor,
  projectId: string,
  input: z.infer<typeof createProposalSchema>
) {
  requireRole(actor, ["FREELANCER"]);
  const data = createProposalSchema.parse(input);

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { client: { select: { id: true, email: true, name: true } } },
  });
  if (!project) throw new AppError("NOT_FOUND", "Project not found.");
  if (project.clientId === actor.id) {
    throw new AppError("FORBIDDEN", "You cannot submit a proposal to your own project.");
  }
  if (project.status !== "PUBLISHED") {
    throw new AppError(
      "CONFLICT",
      "Proposals are only accepted while the project is published."
    );
  }

  if (data.proposedMilestones && data.proposedMilestones.length > 0) {
    const sum = data.proposedMilestones.reduce((acc, m) => acc + m.amountMinor, 0);
    if (sum !== data.amountMinor) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Sum of proposed milestone amounts must equal the proposal total."
      );
    }
  }

  const existing = await prisma.proposal.findUnique({
    where: { projectId_freelancerId: { projectId, freelancerId: actor.id } },
  });
  if (existing) {
    throw new AppError(
      "CONFLICT",
      "You have already submitted a proposal for this project."
    );
  }

  const proposal = await prisma.$transaction(async (tx) => {
    const created = await tx.proposal.create({
      data: {
        projectId,
        freelancerId: actor.id,
        coverLetter: data.coverLetter,
        amountMinor: data.amountMinor,
        currency: data.currency,
        estimatedDays: data.estimatedDays,
        proposedMilestonesJson: data.proposedMilestones
          ? JSON.stringify(data.proposedMilestones)
          : null,
        status: "SUBMITTED",
      },
    });

    await enqueueOutboxEvent(tx, "PROPOSAL_SUBMITTED", {
      userId: project.clientId,
      notificationType: "PROPOSAL",
      title: `New proposal on "${project.title}"`,
      body: `${actor.name ?? "A freelancer"} submitted a proposal for your project.`,
      linkUrl: `/client/projects/${projectId}/proposals`,
      emailTo: project.client.email,
      emailSubject: `New proposal received for ${project.title}`,
      emailBody: `Log in to review the proposal on ${project.title}.`,
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "PROPOSAL_SUBMITTED",
      targetType: "Proposal",
      targetId: created.id,
      metadata: { projectId },
    });

    return created;
  });

  await processPendingOutboxEvents();
  return proposal;
}

export async function listProjectProposals(actor: SessionActor, projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw new AppError("NOT_FOUND", "Project not found.");

  const isStaff = hasRole(actor, "ADMIN") || hasRole(actor, "SUPPORT");
  if (project.clientId !== actor.id && !isStaff) {
    throw new AppError("FORBIDDEN", "Only the project owner can view all proposals.");
  }

  return prisma.proposal.findMany({
    where: { projectId },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: {
      freelancer: {
        select: {
          id: true,
          name: true,
          freelancerProfile: {
            include: { skills: { include: { skill: true } } },
          },
          reviewsReceived: { select: { rating: true } },
        },
      },
    },
  });
}

export async function updateProposalStatusByClientOrFreelancer(
  actor: SessionActor,
  proposalId: string,
  action: "SHORTLIST" | "REJECT" | "WITHDRAW"
) {
  const proposal = await prisma.proposal.findUnique({
    where: { id: proposalId },
    include: { project: true },
  });
  if (!proposal) throw new AppError("NOT_FOUND", "Proposal not found.");

  if (action === "WITHDRAW") {
    if (proposal.freelancerId !== actor.id) {
      throw new AppError("FORBIDDEN", "Only the freelancer can withdraw their proposal.");
    }
    if (!["SUBMITTED", "VIEWED", "SHORTLISTED"].includes(proposal.status)) {
      throw new AppError("CONFLICT", "This proposal can no longer be withdrawn.");
    }
    return prisma.proposal.update({
      where: { id: proposalId },
      data: { status: "WITHDRAWN" },
    });
  }

  if (proposal.project.clientId !== actor.id) {
    throw new AppError("FORBIDDEN", "Only the project owner can update proposal status.");
  }
  if (!["SUBMITTED", "VIEWED", "SHORTLISTED"].includes(proposal.status)) {
    throw new AppError("CONFLICT", "Proposal cannot be updated in its current state.");
  }

  const nextStatus = action === "SHORTLIST" ? "SHORTLISTED" : "REJECTED";
  return prisma.proposal.update({
    where: { id: proposalId },
    data: { status: nextStatus },
  });
}

/**
 * Atomically accepts a single proposal, updates project status to IN_PROGRESS,
 * snapshots commercial terms into a Contract, creates initial Milestones,
 * rejects competing proposals, and opens a private Conversation.
 */
export async function acceptProposalAtomically(
  actor: SessionActor,
  proposalId: string
) {
  const proposal = await prisma.proposal.findUnique({
    where: { id: proposalId },
    include: {
      project: true,
      freelancer: { select: { id: true, email: true, name: true } },
    },
  });
  if (!proposal) throw new AppError("NOT_FOUND", "Proposal not found.");

  if (proposal.project.clientId !== actor.id) {
    throw new AppError("FORBIDDEN", "Only the project owner can accept a proposal.");
  }
  if (!["SUBMITTED", "VIEWED", "SHORTLISTED"].includes(proposal.status)) {
    throw new AppError("CONFLICT", "This proposal is not eligible for acceptance.");
  }

  const proposedMilestones = safeJsonParse<
    Array<{ title: string; description?: string; amountMinor: number }>
  >(proposal.proposedMilestonesJson, []);

  const milestonesToCreate =
    proposedMilestones.length > 0
      ? proposedMilestones.map((m, idx) => ({
          title: m.title,
          description: m.description ?? null,
          orderIndex: idx + 1,
          amountMinor: m.amountMinor,
          currency: proposal.currency,
          status: "PENDING",
        }))
      : [
          {
            title: "Project Delivery Milestone",
            description: `Full delivery for ${proposal.project.title}`,
            orderIndex: 1,
            amountMinor: proposal.amountMinor,
            currency: proposal.currency,
            status: "PENDING",
          },
        ];

  const termsSnapshot = {
    projectId: proposal.project.id,
    projectTitle: proposal.project.title,
    projectDescription: proposal.project.description,
    budgetType: proposal.project.budgetType,
    proposalId: proposal.id,
    agreedAmountMinor: proposal.amountMinor,
    currency: proposal.currency,
    estimatedDays: proposal.estimatedDays,
    coverLetter: proposal.coverLetter,
    acceptedAt: new Date().toISOString(),
  };

  const contract = await prisma.$transaction(async (tx) => {
    // Conditional concurrency-safe update on Project to prevent simultaneous acceptance race
    const projectUpdate = await tx.project.updateMany({
      where: {
        id: proposal.projectId,
        status: "PUBLISHED",
      },
      data: {
        status: "IN_PROGRESS",
      },
    });

    if (projectUpdate.count !== 1) {
      throw new AppError(
        "CONFLICT",
        "Project is no longer open for hiring or another proposal was already accepted."
      );
    }

    const proposalUpdate = await tx.proposal.updateMany({
      where: {
        id: proposal.id,
        status: { in: ["SUBMITTED", "VIEWED", "SHORTLISTED"] },
      },
      data: { status: "ACCEPTED" },
    });

    if (proposalUpdate.count !== 1) {
      throw new AppError("CONFLICT", "Proposal state changed concurrently.");
    }

    await tx.proposal.updateMany({
      where: {
        projectId: proposal.projectId,
        id: { not: proposal.id },
        status: { in: ["SUBMITTED", "VIEWED", "SHORTLISTED"] },
      },
      data: { status: "REJECTED" },
    });

    const createdContract = await tx.contract.create({
      data: {
        projectId: proposal.projectId,
        proposalId: proposal.id,
        clientId: proposal.project.clientId,
        freelancerId: proposal.freelancerId,
        title: proposal.project.title,
        termsSnapshotJson: JSON.stringify(termsSnapshot),
        totalAmountMinor: proposal.amountMinor,
        currency: proposal.currency,
        status: "ACTIVE",
        milestones: {
          create: milestonesToCreate,
        },
      },
      include: {
        milestones: { orderBy: { orderIndex: "asc" } },
      },
    });

    await tx.conversation.create({
      data: {
        projectId: proposal.projectId,
        contractId: createdContract.id,
        title: `Contract: ${proposal.project.title}`,
        members: {
          create: [
            { userId: proposal.project.clientId },
            { userId: proposal.freelancerId },
          ],
        },
      },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "PROPOSAL_ACCEPTED_CONTRACT_CREATED",
      targetType: "Contract",
      targetId: createdContract.id,
      metadata: {
        projectId: proposal.projectId,
        proposalId: proposal.id,
        freelancerId: proposal.freelancerId,
      },
    });

    await enqueueOutboxEvent(tx, "CONTRACT_CREATED", {
      userId: proposal.freelancerId,
      notificationType: "CONTRACT",
      title: `Proposal accepted: "${proposal.project.title}"`,
      body: "Your proposal was accepted and a contract has been created.",
      linkUrl: `/contracts/${createdContract.id}`,
      emailTo: proposal.freelancer.email,
      emailSubject: `You were hired for ${proposal.project.title}`,
      emailBody: `Your proposal was accepted. View contract details in your workspace.`,
    });

    return createdContract;
  });

  await processPendingOutboxEvents();
  return contract;
}
