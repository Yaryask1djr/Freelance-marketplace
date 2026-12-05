import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import {
  AVAILABILITY_STATES,
  EXPERIENCE_LEVELS,
  SUPPORTED_CURRENCIES,
} from "@/lib/constants";
import { SessionActor, requireRole } from "@/modules/auth/policies";
import { writeAuditLog } from "@/modules/audit/audit.service";
import { isSafeHttpUrl } from "@/lib/utils";

const safeHttpUrlSchema = z
  .string()
  .trim()
  .url()
  .max(300)
  .refine((val) => isSafeHttpUrl(val), {
    message: "URL must use http:// or https:// protocol.",
  });

export const clientProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(100),
  organization: z.string().trim().max(120).optional().nullable(),
  industry: z.string().trim().max(80).optional().nullable(),
  location: z.string().trim().max(100).optional().nullable(),
  website: safeHttpUrlSchema.optional().or(z.literal("")).nullable(),
  bio: z.string().trim().max(2000).optional().nullable(),
});

export const freelancerProfileSchema = z.object({
  headline: z.string().trim().min(4).max(140),
  bio: z.string().trim().min(20).max(4000),
  hourlyRateMinor: z.number().int().min(0).max(500_000_000),
  currency: z.enum(SUPPORTED_CURRENCIES).default("NGN"),
  experienceLevel: z.enum(EXPERIENCE_LEVELS),
  yearsExperience: z.number().int().min(0).max(60),
  availability: z.enum(AVAILABILITY_STATES),
  location: z.string().trim().max(100).optional().nullable(),
  languages: z.string().trim().min(2).max(200),
  education: z.string().trim().max(500).optional().nullable(),
  experienceSummary: z.string().trim().max(2000).optional().nullable(),
  skillIds: z.array(z.string()).max(20).optional(),
});

export const portfolioItemSchema = z.object({
  title: z.string().trim().min(3).max(120),
  summary: z.string().trim().min(10).max(2000),
  projectUrl: safeHttpUrlSchema.optional().or(z.literal("")).nullable(),
  isPublished: z.boolean().default(true),
  assets: z
    .array(
      z.object({
        fileKey: z.string().min(1),
        fileName: z.string().min(1),
        mimeType: z.string().min(1),
        sizeBytes: z.number().int().positive(),
      })
    )
    .max(5)
    .optional(),
});

export async function getUserAccountSummary(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      status: true,
      emailVerifiedAt: true,
      createdAt: true,
      roles: { select: { role: true } },
      clientProfile: true,
      freelancerProfile: {
        include: {
          skills: { include: { skill: true } },
          portfolioItems: {
            include: { assets: true },
            orderBy: { createdAt: "desc" },
          },
        },
      },
    },
  });
  if (!user) throw new AppError("NOT_FOUND", "User not found.");
  return user;
}

export async function upsertClientProfile(
  actor: SessionActor,
  input: z.infer<typeof clientProfileSchema>
) {
  requireRole(actor, ["CLIENT", "ADMIN"]);
  const data = clientProfileSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    const profile = await tx.clientProfile.upsert({
      where: { userId: actor.id },
      update: {
        displayName: data.displayName,
        organization: data.organization || null,
        industry: data.industry || null,
        location: data.location || null,
        website: data.website || null,
        bio: data.bio || null,
      },
      create: {
        userId: actor.id,
        displayName: data.displayName,
        organization: data.organization || null,
        industry: data.industry || null,
        location: data.location || null,
        website: data.website || null,
        bio: data.bio || null,
      },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "CLIENT_PROFILE_UPDATED",
      targetType: "ClientProfile",
      targetId: profile.id,
    });
    return profile;
  });
}

export async function upsertFreelancerProfile(
  actor: SessionActor,
  input: z.infer<typeof freelancerProfileSchema>
) {
  requireRole(actor, ["FREELANCER", "ADMIN"]);
  const data = freelancerProfileSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    const profile = await tx.freelancerProfile.upsert({
      where: { userId: actor.id },
      update: {
        headline: data.headline,
        bio: data.bio,
        hourlyRateMinor: data.hourlyRateMinor,
        currency: data.currency,
        experienceLevel: data.experienceLevel,
        yearsExperience: data.yearsExperience,
        availability: data.availability,
        location: data.location || null,
        languages: data.languages,
        education: data.education || null,
        experienceSummary: data.experienceSummary || null,
      },
      create: {
        userId: actor.id,
        headline: data.headline,
        bio: data.bio,
        hourlyRateMinor: data.hourlyRateMinor,
        currency: data.currency,
        experienceLevel: data.experienceLevel,
        yearsExperience: data.yearsExperience,
        availability: data.availability,
        location: data.location || null,
        languages: data.languages,
        education: data.education || null,
        experienceSummary: data.experienceSummary || null,
      },
    });

    if (data.skillIds) {
      await tx.freelancerSkill.deleteMany({
        where: { freelancerProfileId: profile.id },
      });
      if (data.skillIds.length > 0) {
        const uniqueSkillIds = Array.from(new Set(data.skillIds));
        await tx.freelancerSkill.createMany({
          data: uniqueSkillIds.map((skillId) => ({
            freelancerProfileId: profile.id,
            skillId,
          })),
        });
      }
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "FREELANCER_PROFILE_UPDATED",
      targetType: "FreelancerProfile",
      targetId: profile.id,
    });

    return profile;
  });
}

export async function createPortfolioItem(
  actor: SessionActor,
  input: z.infer<typeof portfolioItemSchema>
) {
  requireRole(actor, ["FREELANCER"]);
  const data = portfolioItemSchema.parse(input);

  const profile = await prisma.freelancerProfile.findUnique({
    where: { userId: actor.id },
  });
  if (!profile) {
    throw new AppError("VALIDATION_ERROR", "Complete your freelancer profile first.");
  }

  return prisma.portfolioItem.create({
    data: {
      freelancerProfileId: profile.id,
      title: data.title,
      summary: data.summary,
      projectUrl: data.projectUrl || null,
      isPublished: data.isPublished,
      ...(data.assets && data.assets.length > 0
        ? {
            assets: {
              create: data.assets.map((asset) => ({
                fileKey: asset.fileKey,
                fileName: asset.fileName,
                mimeType: asset.mimeType,
                sizeBytes: asset.sizeBytes,
              })),
            },
          }
        : {}),
    },
    include: { assets: true },
  });
}

export async function updatePortfolioItem(
  actor: SessionActor,
  itemId: string,
  input: Partial<z.infer<typeof portfolioItemSchema>>
) {
  requireRole(actor, ["FREELANCER"]);
  const existing = await prisma.portfolioItem.findUnique({
    where: { id: itemId },
    include: { freelancerProfile: true },
  });
  if (!existing) throw new AppError("NOT_FOUND", "Portfolio item not found.");
  if (existing.freelancerProfile.userId !== actor.id) {
    throw new AppError("FORBIDDEN", "You can only edit your own portfolio items.");
  }

  const parsed = portfolioItemSchema.partial().parse(input);
  return prisma.portfolioItem.update({
    where: { id: itemId },
    data: {
      ...(parsed.title !== undefined ? { title: parsed.title } : {}),
      ...(parsed.summary !== undefined ? { summary: parsed.summary } : {}),
      ...(parsed.projectUrl !== undefined
        ? { projectUrl: parsed.projectUrl || null }
        : {}),
      ...(parsed.isPublished !== undefined ? { isPublished: parsed.isPublished } : {}),
    },
    include: { assets: true },
  });
}

export async function deletePortfolioItem(actor: SessionActor, itemId: string) {
  requireRole(actor, ["FREELANCER"]);
  const existing = await prisma.portfolioItem.findUnique({
    where: { id: itemId },
    include: { freelancerProfile: true },
  });
  if (!existing) throw new AppError("NOT_FOUND", "Portfolio item not found.");
  if (existing.freelancerProfile.userId !== actor.id) {
    throw new AppError("FORBIDDEN", "You can only delete your own portfolio items.");
  }
  await prisma.portfolioItem.delete({ where: { id: itemId } });
  return { deleted: true };
}

export async function listPublicFreelancers(filters: {
  q?: string;
  skill?: string;
  experienceLevel?: string;
  availability?: string;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(24, Math.max(1, filters.limit ?? 12));
  const skip = (page - 1) * limit;

  const where = {
    user: { status: "ACTIVE" },
    ...(filters.experienceLevel ? { experienceLevel: filters.experienceLevel } : {}),
    ...(filters.availability ? { availability: filters.availability } : {}),
    ...(filters.q
      ? {
          OR: [
            { headline: { contains: filters.q } },
            { bio: { contains: filters.q } },
            { user: { name: { contains: filters.q } } },
          ],
        }
      : {}),
    ...(filters.skill
      ? {
          skills: {
            some: {
              skill: { slug: filters.skill },
            },
          },
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.freelancerProfile.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ verified: "desc" }, { updatedAt: "desc" }],
      include: {
        user: {
          select: {
            id: true,
            name: true,
            reviewsReceived: { select: { rating: true } },
            freelancerContracts: {
              where: { status: "COMPLETED" },
              select: { id: true },
            },
          },
        },
        skills: { include: { skill: true } },
      },
    }),
    prisma.freelancerProfile.count({ where }),
  ]);

  return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export async function getPublicFreelancerByUserId(userId: string) {
  const profile = await prisma.freelancerProfile.findUnique({
    where: { userId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          status: true,
          createdAt: true,
          reviewsReceived: {
            include: {
              reviewer: { select: { id: true, name: true } },
              contract: { select: { id: true, title: true } },
            },
            orderBy: { createdAt: "desc" },
          },
          freelancerContracts: {
            where: { status: "COMPLETED" },
            select: { id: true },
          },
        },
      },
      skills: { include: { skill: true } },
      portfolioItems: {
        where: { isPublished: true },
        include: { assets: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!profile || profile.user.status !== "ACTIVE") {
    throw new AppError("NOT_FOUND", "Freelancer profile not found.");
  }
  return profile;
}
