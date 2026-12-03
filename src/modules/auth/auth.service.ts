import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { SELF_REGISTER_ROLES } from "@/lib/constants";
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
} from "./passwords";
import { writeAuditLog } from "@/modules/audit/audit.service";
import {
  enqueueOutboxEvent,
  processPendingOutboxEvents,
} from "@/modules/notifications/outbox.service";

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(180),
  password: z.string().min(8).max(128),
  roles: z
    .array(z.enum(SELF_REGISTER_ROLES))
    .min(1, "Select at least one marketplace role"),
});

export async function registerUser(input: z.infer<typeof registerSchema>) {
  const data = registerSchema.parse(input);
  const email = data.email.toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError("CONFLICT", "An account with this email already exists.");
  }

  const passwordHash = await hashPassword(data.password);
  const rawToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const uniqueRoles = Array.from(new Set(data.roles));

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name: data.name,
        email,
        passwordHash,
        status: "ACTIVE",
        roles: {
          create: uniqueRoles.map((role) => ({ role })),
        },
        ...(uniqueRoles.includes("CLIENT")
          ? {
              clientProfile: {
                create: {
                  displayName: data.name,
                },
              },
            }
          : {}),
        ...(uniqueRoles.includes("FREELANCER")
          ? {
              freelancerProfile: {
                create: {
                  headline: "Independent Professional",
                  bio: "Profile setup in progress.",
                  hourlyRateMinor: 1500000,
                },
              },
            }
          : {}),
        verificationTokens: {
          create: {
            tokenHash,
            type: "EMAIL_VERIFY",
            expiresAt,
          },
        },
      },
      include: { roles: true },
    });

    await writeAuditLog(tx, {
      actorId: created.id,
      action: "USER_REGISTERED",
      targetType: "User",
      targetId: created.id,
      metadata: { roles: uniqueRoles },
    });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    await enqueueOutboxEvent(tx, "USER_VERIFICATION_EMAIL", {
      userId: created.id,
      notificationType: "WELCOME",
      title: "Welcome to Freelance Marketplace",
      body: "Verify your email address and complete your profile to unlock all features.",
      linkUrl: "/settings",
      emailTo: created.email,
      emailSubject: "Verify your Freelance Marketplace account",
      emailBody: `Verify your email by opening: ${appUrl}/verify-email?token=${rawToken}`,
    });

    return created;
  });

  await processPendingOutboxEvents();

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    roles: user.roles.map((r) => r.role),
    verificationTokenDevPreview:
      process.env.NODE_ENV !== "production" ? rawToken : undefined,
  };
}

export async function verifyEmailToken(rawToken: string) {
  if (!rawToken || rawToken.length < 16) {
    throw new AppError("VALIDATION_ERROR", "Invalid verification token.");
  }
  const tokenHash = hashOpaqueToken(rawToken);
  const token = await prisma.verificationToken.findUnique({
    where: { tokenHash },
  });

  if (!token || token.type !== "EMAIL_VERIFY" || token.usedAt) {
    throw new AppError("VALIDATION_ERROR", "Verification link is invalid or already used.");
  }
  if (token.expiresAt < new Date()) {
    throw new AppError("VALIDATION_ERROR", "Verification link has expired.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.verificationToken.update({
      where: { id: token.id },
      data: { usedAt: new Date() },
    });
    await tx.user.update({
      where: { id: token.userId },
      data: { emailVerifiedAt: new Date() },
    });
    await writeAuditLog(tx, {
      actorId: token.userId,
      action: "EMAIL_VERIFIED",
      targetType: "User",
      targetId: token.userId,
    });
  });

  return { verified: true };
}

export async function requestPasswordReset(emailInput: string) {
  const email = emailInput.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  // Return uniform response to prevent account enumeration
  if (!user || user.status === "SUSPENDED") {
    return { requested: true };
  }

  const rawToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  await prisma.$transaction(async (tx) => {
    await tx.verificationToken.create({
      data: {
        userId: user.id,
        tokenHash,
        type: "PASSWORD_RESET",
        expiresAt,
      },
    });
    await enqueueOutboxEvent(tx, "PASSWORD_RESET_EMAIL", {
      userId: user.id,
      notificationType: "SECURITY",
      title: "Password reset requested",
      body: "A password reset was requested for your account.",
      emailTo: user.email,
      emailSubject: "Reset your Freelance Marketplace password",
      emailBody: `Reset your password at: ${appUrl}/reset-password?token=${rawToken}`,
    });
  });

  await processPendingOutboxEvents();

  return {
    requested: true,
    resetTokenDevPreview:
      process.env.NODE_ENV !== "production" ? rawToken : undefined,
  };
}

export async function resetPasswordWithToken(rawToken: string, newPassword: string) {
  if (!rawToken || newPassword.length < 8) {
    throw new AppError("VALIDATION_ERROR", "Valid token and password (min 8 chars) required.");
  }
  const tokenHash = hashOpaqueToken(rawToken);
  const token = await prisma.verificationToken.findUnique({
    where: { tokenHash },
  });

  if (!token || token.type !== "PASSWORD_RESET" || token.usedAt) {
    throw new AppError("VALIDATION_ERROR", "Reset token is invalid or already used.");
  }
  if (token.expiresAt < new Date()) {
    throw new AppError("VALIDATION_ERROR", "Reset token has expired.");
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.verificationToken.update({
      where: { id: token.id },
      data: { usedAt: new Date() },
    });
    await tx.user.update({
      where: { id: token.userId },
      data: { passwordHash },
    });
    await writeAuditLog(tx, {
      actorId: token.userId,
      action: "PASSWORD_RESET_COMPLETED",
      targetType: "User",
      targetId: token.userId,
    });
  });

  return { reset: true };
}
