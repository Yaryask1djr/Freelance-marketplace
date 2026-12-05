import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { USER_ROLES, USER_STATUSES } from "@/lib/constants";
import { slugify } from "@/lib/utils";
import { SessionActor, requireAdmin, requireStaff } from "@/modules/auth/policies";
import { writeAuditLog } from "@/modules/audit/audit.service";

export async function getAdminOverviewMetrics(actor: SessionActor) {
  requireStaff(actor);

  const [
    totalUsers,
    publishedProjects,
    activeContracts,
    openDisputes,
    openReports,
    paymentsTotal,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.project.count({ where: { status: "PUBLISHED" } }),
    prisma.contract.count({ where: { status: "ACTIVE" } }),
    prisma.dispute.count({ where: { status: { in: ["OPEN", "UNDER_REVIEW"] } } }),
    prisma.report.count({ where: { status: { in: ["OPEN", "REVIEWING"] } } }),
    prisma.payment.aggregate({
      where: {
        status: { in: ["FUNDS_RECORDED", "ELIGIBLE_FOR_RELEASE", "TRANSFERRED"] },
      },
      _sum: { amountMinor: true, platformFeeMinor: true },
    }),
  ]);

  return {
    totalUsers,
    publishedProjects,
    activeContracts,
    openDisputes,
    openReports,
    verifiedVolumeMinor: paymentsTotal._sum.amountMinor ?? 0,
    platformFeesMinor: paymentsTotal._sum.platformFeeMinor ?? 0,
  };
}

export const updateUserGovernanceSchema = z.object({
  status: z.enum(USER_STATUSES).optional(),
  roles: z.array(z.enum(USER_ROLES)).min(1).optional(),
  verifyProfiles: z.boolean().optional(),
});

export async function updateUserByAdmin(
  actor: SessionActor,
  targetUserId: string,
  input: z.infer<typeof updateUserGovernanceSchema>
) {
  requireAdmin(actor);
  const data = updateUserGovernanceSchema.parse(input);

  const target = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!target) throw new AppError("NOT_FOUND", "Target user not found.");

  if (
    targetUserId === actor.id &&
    (data.status === "SUSPENDED" ||
      (data.roles && !data.roles.includes("ADMIN")))
  ) {
    throw new AppError(
      "CONFLICT",
      "Administrators cannot suspend themselves or remove their own ADMIN role."
    );
  }

  return prisma.$transaction(async (tx) => {
    if (data.status) {
      await tx.user.update({
        where: { id: targetUserId },
        data: { status: data.status },
      });
    }

    if (data.roles) {
      await tx.userRole.deleteMany({ where: { userId: targetUserId } });
      await tx.userRole.createMany({
        data: Array.from(new Set(data.roles)).map((role) => ({
          userId: targetUserId,
          role,
          grantedById: actor.id,
        })),
      });
    }

    if (typeof data.verifyProfiles === "boolean") {
      await tx.clientProfile.updateMany({
        where: { userId: targetUserId },
        data: { verified: data.verifyProfiles },
      });
      await tx.freelancerProfile.updateMany({
        where: { userId: targetUserId },
        data: { verified: data.verifyProfiles },
      });
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "ADMIN_USER_UPDATED",
      targetType: "User",
      targetId: targetUserId,
      metadata: data,
    });

    return tx.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        email: true,
        name: true,
        status: true,
        roles: { select: { role: true } },
      },
    });
  });
}

export async function createCategoryOrSkill(
  actor: SessionActor,
  input:
    | { kind: "CATEGORY"; name: string; description?: string }
    | { kind: "SKILL"; name: string; categoryId?: string }
) {
  requireAdmin(actor);
  const name = input.name.trim();
  if (name.length < 2) throw new AppError("VALIDATION_ERROR", "Name is too short.");
  const slug = slugify(name);

  if (input.kind === "CATEGORY") {
    const cat = await prisma.category.create({
      data: { name, slug, description: input.description ?? null },
    });
    await writeAuditLog(prisma, {
      actorId: actor.id,
      action: "CATEGORY_CREATED",
      targetType: "Category",
      targetId: cat.id,
    });
    return cat;
  }

  const skill = await prisma.skill.create({
    data: { name, slug, categoryId: input.categoryId ?? null },
  });
  await writeAuditLog(prisma, {
    actorId: actor.id,
    action: "SKILL_CREATED",
    targetType: "Skill",
    targetId: skill.id,
  });
  return skill;
}
