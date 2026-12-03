import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { SessionActor } from "@/modules/auth/policies";
import { writeAuditLog } from "@/modules/audit/audit.service";

export const createReviewSchema = z.object({
  contractId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(2000),
});

export async function createContractReview(
  actor: SessionActor,
  input: z.infer<typeof createReviewSchema>
) {
  const data = createReviewSchema.parse(input);
  const contract = await prisma.contract.findUnique({
    where: { id: data.contractId },
  });
  if (!contract) throw new AppError("NOT_FOUND", "Contract not found.");

  if (contract.clientId !== actor.id && contract.freelancerId !== actor.id) {
    throw new AppError("FORBIDDEN", "Only contract participants can submit reviews.");
  }

  if (contract.status !== "COMPLETED") {
    throw new AppError(
      "CONFLICT",
      "Reviews can only be submitted after the contract is completed."
    );
  }

  const existing = await prisma.review.findUnique({
    where: {
      contractId_reviewerId: {
        contractId: contract.id,
        reviewerId: actor.id,
      },
    },
  });
  if (existing) {
    throw new AppError("CONFLICT", "You have already submitted a review for this contract.");
  }

  const revieweeId =
    contract.clientId === actor.id ? contract.freelancerId : contract.clientId;

  return prisma.$transaction(async (tx) => {
    const review = await tx.review.create({
      data: {
        contractId: contract.id,
        reviewerId: actor.id,
        revieweeId,
        rating: data.rating,
        comment: data.comment,
      },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "REVIEW_CREATED",
      targetType: "Review",
      targetId: review.id,
      metadata: { contractId: contract.id, rating: data.rating },
    });

    return review;
  });
}
