import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import {
  BUDGET_TYPES,
  EXPERIENCE_LEVELS,
  ProjectStatusType,
  SUPPORTED_CURRENCIES,
} from "@/lib/constants";
import { SessionActor, hasRole, requireRole } from "@/modules/auth/policies";
import { writeAuditLog } from "@/modules/audit/audit.service";

export const createProjectSchema = z.object({
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().min(20).max(8000),
  categoryId: z.string().min(1).optional().nullable(),
  budgetType: z.enum(BUDGET_TYPES).default("FIXED"),
  currency: z.enum(SUPPORTED_CURRENCIES).default("NGN"),
  budgetMin: z.number().int().min(0).optional().nullable(),
  budgetMax: z.number().int().min(0).optional().nullable(),
  experienceLevel: z.enum(EXPERIENCE_LEVELS).default("INTERMEDIATE"),
  durationLabel: z.string().trim().min(2).max(60).default("1-3 months"),
  deadline: z.string().datetime().optional().nullable(),
  skillIds: z.array(z.string()).max(15).optional(),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("DRAFT"),
  attachments: z
    .array(
      z.object({
        fileKey: z.string(),
        fileName: z.string(),
        mimeType: z.string(),
        sizeBytes: z.number().int().positive(),
      })
    )
    .max(5)
    .optional(),
});

export const updateProjectSchema = createProjectSchema.partial().extend({
  status: z.enum(["DRAFT", "PUBLISHED", "PAUSED", "CLOSED"]).optional(),
});

const ALLOWED_PROJECT_TRANSITIONS: Record<ProjectStatusType, ProjectStatusType[]> = {
  DRAFT: ["PUBLISHED", "CLOSED"],
  PUBLISHED: ["PAUSED", "CLOSED"],
  PAUSED: ["PUBLISHED", "CLOSED"],
  IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [],
  CLOSED: [],
};

export async function createProject(
  actor: SessionActor,
  input: z.infer<typeof createProjectSchema>
) {
  requireRole(actor, ["CLIENT"]);
  const data = createProjectSchema.parse(input);

  if (
    data.budgetMin !== null &&
    data.budgetMin !== undefined &&
    data.budgetMax !== null &&
    data.budgetMax !== undefined &&
    data.budgetMin > data.budgetMax
  ) {
    throw new AppError("VALIDATION_ERROR", "Minimum budget cannot exceed maximum budget.");
  }

  return prisma.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        clientId: actor.id,
        categoryId: data.categoryId || null,
        title: data.title,
        description: data.description,
        status: data.status,
        budgetType: data.budgetType,
        currency: data.currency,
        budgetMin: data.budgetMin ?? null,
        budgetMax: data.budgetMax ?? null,
        experienceLevel: data.experienceLevel,
        durationLabel: data.durationLabel,
        deadline: data.deadline ? new Date(data.deadline) : null,
        attachmentsJson: data.attachments ? JSON.stringify(data.attachments) : null,
        ...(data.skillIds && data.skillIds.length > 0
          ? {
              skills: {
                create: Array.from(new Set(data.skillIds)).map((skillId) => ({
                  skillId,
                })),
              },
            }
          : {}),
      },
      include: {
        category: true,
        skills: { include: { skill: true } },
      },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: data.status === "PUBLISHED" ? "PROJECT_PUBLISHED" : "PROJECT_CREATED",
      targetType: "Project",
      targetId: project.id,
    });

    return project;
  });
}

export async function updateProject(
  actor: SessionActor,
  projectId: string,
  input: z.infer<typeof updateProjectSchema>
) {
  const existing = await prisma.project.findUnique({ where: { id: projectId } });
  if (!existing) throw new AppError("NOT_FOUND", "Project not found.");

  const isOwner = existing.clientId === actor.id;
  const isAdmin = hasRole(actor, "ADMIN");
  const isSupport = hasRole(actor, "SUPPORT");
  if (!isOwner && !isAdmin && !isSupport) {
    throw new AppError("FORBIDDEN", "Only the project owner can update this project.");
  }

  const data = updateProjectSchema.parse(input);

  // Support officers may moderate visibility (PAUSED/CLOSED), not rewrite client content/budgets.
  if (!isOwner && !isAdmin && isSupport) {
    const allowedSupportKeys = new Set(["status"]);
    const providedKeys = Object.entries(data)
      .filter(([, v]) => v !== undefined)
      .map(([k]) => k);
    const hasDisallowedEdits = providedKeys.some((k) => !allowedSupportKeys.has(k));
    if (
      hasDisallowedEdits ||
      (data.status && !["PAUSED", "CLOSED"].includes(data.status))
    ) {
      throw new AppError(
        "FORBIDDEN",
        "Support officers can only pause or close projects for moderation."
      );
    }
  }

  if (data.status && data.status !== existing.status) {
    const allowed = ALLOWED_PROJECT_TRANSITIONS[existing.status as ProjectStatusType] ?? [];
    if (!allowed.includes(data.status)) {
      throw new AppError(
        "CONFLICT",
        `Cannot transition project from ${existing.status} to ${data.status}.`
      );
    }
  }

  if (existing.status === "IN_PROGRESS" || existing.status === "COMPLETED") {
    throw new AppError(
      "CONFLICT",
      "Projects already in progress or completed cannot be edited directly."
    );
  }

  return prisma.$transaction(async (tx) => {
    if (data.skillIds) {
      await tx.projectSkill.deleteMany({ where: { projectId } });
      if (data.skillIds.length > 0) {
        await tx.projectSkill.createMany({
          data: Array.from(new Set(data.skillIds)).map((skillId) => ({
            projectId,
            skillId,
          })),
        });
      }
    }

    const updated = await tx.project.update({
      where: { id: projectId },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.categoryId !== undefined ? { categoryId: data.categoryId || null } : {}),
        ...(data.budgetType !== undefined ? { budgetType: data.budgetType } : {}),
        ...(data.currency !== undefined ? { currency: data.currency } : {}),
        ...(data.budgetMin !== undefined ? { budgetMin: data.budgetMin } : {}),
        ...(data.budgetMax !== undefined ? { budgetMax: data.budgetMax } : {}),
        ...(data.experienceLevel !== undefined
          ? { experienceLevel: data.experienceLevel }
          : {}),
        ...(data.durationLabel !== undefined ? { durationLabel: data.durationLabel } : {}),
        ...(data.deadline !== undefined
          ? { deadline: data.deadline ? new Date(data.deadline) : null }
          : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
      },
      include: {
        category: true,
        skills: { include: { skill: true } },
      },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "PROJECT_UPDATED",
      targetType: "Project",
      targetId: projectId,
      metadata: { status: updated.status },
    });

    return updated;
  });
}

export async function listPublicProjects(filters: {
  q?: string;
  category?: string;
  skill?: string;
  budgetType?: string;
  experienceLevel?: string;
  sort?: "newest" | "budget_high" | "budget_low";
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(24, Math.max(1, filters.limit ?? 10));
  const skip = (page - 1) * limit;

  const where = {
    status: "PUBLISHED",
    ...(filters.budgetType ? { budgetType: filters.budgetType } : {}),
    ...(filters.experienceLevel ? { experienceLevel: filters.experienceLevel } : {}),
    ...(filters.category ? { category: { slug: filters.category } } : {}),
    ...(filters.skill
      ? { skills: { some: { skill: { slug: filters.skill } } } }
      : {}),
    ...(filters.q
      ? {
          OR: [
            { title: { contains: filters.q } },
            { description: { contains: filters.q } },
          ],
        }
      : {}),
  };

  const orderBy =
    filters.sort === "budget_high"
      ? [{ budgetMax: "desc" as const }, { createdAt: "desc" as const }]
      : filters.sort === "budget_low"
      ? [{ budgetMin: "asc" as const }, { createdAt: "desc" as const }]
      : [{ createdAt: "desc" as const }];

  const [items, total] = await Promise.all([
    prisma.project.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        category: true,
        skills: { include: { skill: true } },
        client: {
          select: {
            id: true,
            name: true,
            clientProfile: {
              select: { displayName: true, organization: true, location: true, verified: true },
            },
          },
        },
        _count: { select: { proposals: true } },
      },
    }),
    prisma.project.count({ where }),
  ]);

  return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export async function getProjectDetail(
  projectId: string,
  viewer?: SessionActor | null
) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      category: true,
      skills: { include: { skill: true } },
      client: {
        select: {
          id: true,
          name: true,
          createdAt: true,
          clientProfile: true,
          _count: { select: { projects: true } },
        },
      },
      _count: { select: { proposals: true } },
      contract: { select: { id: true, status: true } },
    },
  });

  if (!project) throw new AppError("NOT_FOUND", "Project not found.");

  const isOwner = viewer?.id === project.clientId;
  const isStaff =
    viewer && (hasRole(viewer, "ADMIN") || hasRole(viewer, "SUPPORT"));

  if (project.status === "DRAFT" && !isOwner && !isStaff) {
    throw new AppError("NOT_FOUND", "Project not found.");
  }

  return project;
}

export async function toggleSavedProject(actor: SessionActor, projectId: string) {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project || project.status === "DRAFT") {
    throw new AppError("NOT_FOUND", "Project not found.");
  }

  const existing = await prisma.savedProject.findUnique({
    where: { userId_projectId: { userId: actor.id, projectId } },
  });

  if (existing) {
    await prisma.savedProject.delete({ where: { id: existing.id } });
    return { saved: false };
  }

  await prisma.savedProject.create({
    data: { userId: actor.id, projectId },
  });
  return { saved: true };
}
