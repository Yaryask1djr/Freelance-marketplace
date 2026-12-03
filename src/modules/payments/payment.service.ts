import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { FEE_POLICY_VERSION, LedgerAccountType } from "@/lib/constants";
import { calculateFeeBreakdown } from "@/lib/money";
import { SessionActor, hasRole } from "@/modules/auth/policies";
import { writeAuditLog } from "@/modules/audit/audit.service";
import {
  enqueueOutboxEvent,
  processPendingOutboxEvents,
} from "@/modules/notifications/outbox.service";
import { getPaymentProvider } from "./payment.provider";

export const checkoutSchema = z.object({
  milestoneId: z.string().min(1),
  idempotencyKey: z.string().min(8).max(120).optional(),
});

async function getOrCreateLedgerAccount(
  tx: Prisma.TransactionClient,
  params: { userId: string | null; accountType: LedgerAccountType; currency: string }
) {
  const existing = await tx.ledgerAccount.findFirst({
    where: {
      userId: params.userId,
      accountType: params.accountType,
      currency: params.currency,
    },
  });
  if (existing) return existing;

  return tx.ledgerAccount.create({
    data: {
      userId: params.userId,
      accountType: params.accountType,
      currency: params.currency,
    },
  });
}

async function postBalancedLedgerPair(
  tx: Prisma.TransactionClient,
  params: {
    debitAccountId: string;
    creditAccountId: string;
    amountMinor: number;
    currency: string;
    paymentId?: string;
    contractId?: string;
    reference: string;
    description: string;
  }
) {
  if (params.amountMinor <= 0) return;

  await tx.ledgerEntry.createMany({
    data: [
      {
        ledgerAccountId: params.debitAccountId,
        paymentId: params.paymentId ?? null,
        contractId: params.contractId ?? null,
        direction: "DEBIT",
        amountMinor: params.amountMinor,
        currency: params.currency,
        reference: params.reference,
        description: params.description,
      },
      {
        ledgerAccountId: params.creditAccountId,
        paymentId: params.paymentId ?? null,
        contractId: params.contractId ?? null,
        direction: "CREDIT",
        amountMinor: params.amountMinor,
        currency: params.currency,
        reference: params.reference,
        description: params.description,
      },
    ],
  });
}

export async function createMilestoneCheckout(
  actor: SessionActor,
  input: z.infer<typeof checkoutSchema>
) {
  const data = checkoutSchema.parse(input);
  const milestone = await prisma.milestone.findUnique({
    where: { id: data.milestoneId },
    include: {
      contract: {
        include: {
          client: { select: { id: true, email: true } },
        },
      },
    },
  });

  if (!milestone) throw new AppError("NOT_FOUND", "Milestone not found.");
  if (milestone.contract.clientId !== actor.id) {
    throw new AppError("FORBIDDEN", "Only the contract client can fund a milestone.");
  }
  if (milestone.contract.status !== "ACTIVE") {
    throw new AppError("CONFLICT", "Only active contracts can be funded.");
  }
  if (!["PENDING", "IN_PROGRESS", "SUBMITTED"].includes(milestone.status)) {
    throw new AppError(
      "CONFLICT",
      `Milestone in status ${milestone.status} does not require funding.`
    );
  }

  const idempotencyKey =
    data.idempotencyKey ?? `checkout_${milestone.id}_${actor.id}_${crypto.randomUUID()}`;

  const existingByKey = await prisma.payment.findUnique({
    where: { idempotencyKey },
  });
  if (existingByKey) {
    return {
      payment: existingByKey,
      checkoutUrl: `/payments/mock-checkout?paymentId=${encodeURIComponent(
        existingByKey.id
      )}&ref=${encodeURIComponent(existingByKey.providerRef)}`,
    };
  }

  const { platformFeeMinor, netMinor } = calculateFeeBreakdown(milestone.amountMinor);
  const provider = getPaymentProvider();

  const tempRef = `pending_${crypto.randomUUID()}`;
  const payment = await prisma.payment.create({
    data: {
      contractId: milestone.contractId,
      milestoneId: milestone.id,
      payerId: actor.id,
      payeeId: milestone.contract.freelancerId,
      amountMinor: milestone.amountMinor,
      platformFeeMinor,
      netAmountMinor: netMinor,
      currency: milestone.currency,
      feePolicyVersion: FEE_POLICY_VERSION,
      provider: provider.name,
      providerRef: tempRef,
      idempotencyKey,
      status: "CREATED",
    },
  });

  const session = await provider.createCheckoutSession({
    paymentId: payment.id,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    customerEmail: milestone.contract.client.email,
    description: `Milestone: ${milestone.title}`,
  });

  const updated = await prisma.payment.update({
    where: { id: payment.id },
    data: {
      providerRef: session.providerRef,
      status: "PENDING_PROVIDER_CONFIRMATION",
    },
  });

  return {
    payment: updated,
    checkoutUrl: session.checkoutUrl,
  };
}

/**
 * Verifies provider webhook signature, stores unique PaymentEvent,
 * updates Payment & Milestone state, and posts balanced LedgerEntries atomically.
 */
export async function processPaymentWebhook(
  rawBody: string,
  signatureHeader: string | null
) {
  const provider = getPaymentProvider();
  const verified = provider.verifyWebhook(rawBody, signatureHeader);

  // Fast idempotency check
  const duplicate = await prisma.paymentEvent.findUnique({
    where: { providerEventId: verified.providerEventId },
  });
  if (duplicate) {
    return { processed: true, duplicate: true, paymentId: duplicate.paymentId };
  }

  const payment = await prisma.payment.findUnique({
    where: { providerRef: verified.providerRef },
    include: { milestone: true, contract: true },
  });
  if (!payment) {
    throw new AppError("NOT_FOUND", "Payment reference not found.");
  }

  if (
    payment.amountMinor !== verified.amountMinor ||
    payment.currency !== verified.currency
  ) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Webhook amount or currency mismatch against recorded payment."
    );
  }

  await prisma.$transaction(async (tx) => {
    try {
      await tx.paymentEvent.create({
        data: {
          paymentId: payment.id,
          provider: provider.name,
          providerEventId: verified.providerEventId,
          eventType: verified.eventType,
          payloadJson: verified.rawPayload,
        },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        // Concurrent duplicate webhook event safely ignored
        return;
      }
      throw err;
    }

    if (verified.eventType === "payment.succeeded") {
      if (
        payment.status === "FUNDS_RECORDED" ||
        payment.status === "ELIGIBLE_FOR_RELEASE" ||
        payment.status === "TRANSFERRED"
      ) {
        return;
      }

      const nextPaymentStatus =
        payment.milestone?.status === "APPROVED"
          ? "ELIGIBLE_FOR_RELEASE"
          : "FUNDS_RECORDED";

      await tx.payment.update({
        where: { id: payment.id },
        data: { status: nextPaymentStatus },
      });

      if (payment.milestoneId && payment.milestone?.status === "PENDING") {
        await tx.milestone.update({
          where: { id: payment.milestoneId },
          data: { status: "FUNDED" },
        });
      }

      const clearingAcct = await getOrCreateLedgerAccount(tx, {
        userId: null,
        accountType: "PROVIDER_CLEARING",
        currency: payment.currency,
      });
      const holdingAcct = await getOrCreateLedgerAccount(tx, {
        userId: null,
        accountType: "PLATFORM_HOLDING",
        currency: payment.currency,
      });
      const freelancerPendingAcct = await getOrCreateLedgerAccount(tx, {
        userId: payment.payeeId,
        accountType: "USER_PENDING",
        currency: payment.currency,
      });

      await postBalancedLedgerPair(tx, {
        debitAccountId: clearingAcct.id,
        creditAccountId: holdingAcct.id,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        paymentId: payment.id,
        contractId: payment.contractId,
        reference: `FUND-${payment.id}`,
        description: `Verified funding received for payment ${payment.providerRef}`,
      });

      await postBalancedLedgerPair(tx, {
        debitAccountId: holdingAcct.id,
        creditAccountId: freelancerPendingAcct.id,
        amountMinor: payment.netAmountMinor,
        currency: payment.currency,
        paymentId: payment.id,
        contractId: payment.contractId,
        reference: `HOLD-NET-${payment.id}`,
        description: `Pending freelancer entitlement (net of platform fee)`,
      });

      await enqueueOutboxEvent(tx, "PAYMENT_RECORDED", {
        userId: payment.payeeId,
        notificationType: "PAYMENT",
        title: "Milestone funding recorded",
        body: `Verified payment recorded for contract "${payment.contract.title}".`,
        linkUrl: `/contracts/${payment.contractId}`,
      });
    } else if (verified.eventType === "payment.failed") {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: "FAILED" },
      });
    } else if (verified.eventType === "payment.refunded") {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: "REFUNDED" },
      });
    }

    await writeAuditLog(tx, {
      actorId: null,
      action: `WEBHOOK_${verified.eventType.toUpperCase()}`,
      targetType: "Payment",
      targetId: payment.id,
      metadata: { providerEventId: verified.providerEventId },
    });
  });

  await processPendingOutboxEvents();
  return { processed: true, duplicate: false, paymentId: payment.id };
}

/**
 * Releases funds for an approved milestone / eligible payment from USER_PENDING
 * to USER_AVAILABLE and records PLATFORM_FEES.
 */
export async function releaseEligibleMilestonePayment(
  actor: SessionActor,
  paymentId: string
) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { milestone: true, contract: true },
  });
  if (!payment) throw new AppError("NOT_FOUND", "Payment not found.");

  const isClient = payment.contract.clientId === actor.id;
  const isAdmin = hasRole(actor, "ADMIN");
  if (!isClient && !isAdmin) {
    throw new AppError("FORBIDDEN", "Not authorised to release this payment.");
  }

  if (payment.milestone && payment.milestone.status !== "APPROVED") {
    throw new AppError(
      "CONFLICT",
      "Milestone must be approved before funds can be released."
    );
  }
  if (payment.status !== "ELIGIBLE_FOR_RELEASE" && payment.status !== "FUNDS_RECORDED") {
    throw new AppError(
      "CONFLICT",
      `Payment in status ${payment.status} is not eligible for release.`
    );
  }

  const provider = getPaymentProvider();
  const transfer = await provider.initiateTransfer({
    paymentId: payment.id,
    amountMinor: payment.netAmountMinor,
    currency: payment.currency,
    recipientUserId: payment.payeeId,
  });

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.payment.update({
      where: { id: payment.id },
      data: { status: transfer.status },
    });

    if (payment.milestoneId) {
      await tx.milestone.update({
        where: { id: payment.milestoneId },
        data: { status: "RELEASED" },
      });
    }

    const freelancerPending = await getOrCreateLedgerAccount(tx, {
      userId: payment.payeeId,
      accountType: "USER_PENDING",
      currency: payment.currency,
    });
    const freelancerAvailable = await getOrCreateLedgerAccount(tx, {
      userId: payment.payeeId,
      accountType: "USER_AVAILABLE",
      currency: payment.currency,
    });
    const platformHolding = await getOrCreateLedgerAccount(tx, {
      userId: null,
      accountType: "PLATFORM_HOLDING",
      currency: payment.currency,
    });
    const platformFees = await getOrCreateLedgerAccount(tx, {
      userId: null,
      accountType: "PLATFORM_FEES",
      currency: payment.currency,
    });

    await postBalancedLedgerPair(tx, {
      debitAccountId: freelancerPending.id,
      creditAccountId: freelancerAvailable.id,
      amountMinor: payment.netAmountMinor,
      currency: payment.currency,
      paymentId: payment.id,
      contractId: payment.contractId,
      reference: `RELEASE-NET-${payment.id}`,
      description: `Milestone payment released to available balance`,
    });

    await postBalancedLedgerPair(tx, {
      debitAccountId: platformHolding.id,
      creditAccountId: platformFees.id,
      amountMinor: payment.platformFeeMinor,
      currency: payment.currency,
      paymentId: payment.id,
      contractId: payment.contractId,
      reference: `FEE-${payment.id}`,
      description: `Platform service fee (${payment.feePolicyVersion})`,
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "PAYMENT_RELEASED",
      targetType: "Payment",
      targetId: payment.id,
      metadata: { transferRef: transfer.transferRef },
    });

    await enqueueOutboxEvent(tx, "PAYMENT_RELEASED", {
      userId: payment.payeeId,
      notificationType: "PAYMENT",
      title: "Funds released to your available balance",
      body: `Net milestone earnings are now marked available for "${payment.contract.title}".`,
      linkUrl: "/freelancer/earnings",
    });

    return res;
  });

  await processPendingOutboxEvents();
  return updated;
}

export async function getUserFinancialSummary(userId: string) {
  const accounts = await prisma.ledgerAccount.findMany({
    where: { userId },
    include: {
      entries: true,
    },
  });

  const computeBalance = (type: LedgerAccountType) => {
    const acct = accounts.find((a) => a.accountType === type);
    if (!acct) return 0;
    return acct.entries.reduce(
      (sum, e) => sum + (e.direction === "CREDIT" ? e.amountMinor : -e.amountMinor),
      0
    );
  };

  const [payments, payouts] = await Promise.all([
    prisma.payment.findMany({
      where: { OR: [{ payerId: userId }, { payeeId: userId }] },
      orderBy: { createdAt: "desc" },
      include: {
        contract: { select: { id: true, title: true } },
        milestone: { select: { id: true, title: true } },
      },
    }),
    prisma.payout.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return {
    availableBalanceMinor: computeBalance("USER_AVAILABLE"),
    pendingBalanceMinor: computeBalance("USER_PENDING"),
    payments,
    payouts,
  };
}

export async function requestUserPayout(actor: SessionActor, amountMinor: number) {
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    throw new AppError("VALIDATION_ERROR", "Payout amount must be a positive integer.");
  }

  const summary = await getUserFinancialSummary(actor.id);
  if (amountMinor > summary.availableBalanceMinor) {
    throw new AppError(
      "CONFLICT",
      "Requested payout exceeds your available balance. Pending funds cannot be withdrawn."
    );
  }

  return prisma.$transaction(async (tx) => {
    const availableAcct = await getOrCreateLedgerAccount(tx, {
      userId: actor.id,
      accountType: "USER_AVAILABLE",
      currency: "NGN",
    });
    const clearingAcct = await getOrCreateLedgerAccount(tx, {
      userId: null,
      accountType: "PROVIDER_CLEARING",
      currency: "NGN",
    });

    const payout = await tx.payout.create({
      data: {
        userId: actor.id,
        amountMinor,
        currency: "NGN",
        provider: process.env.PAYMENT_MODE ?? "mock",
        providerRef: `mock_payout_${crypto.randomUUID()}`,
        status: "PAID",
      },
    });

    await postBalancedLedgerPair(tx, {
      debitAccountId: availableAcct.id,
      creditAccountId: clearingAcct.id,
      amountMinor,
      currency: "NGN",
      reference: `PAYOUT-${payout.id}`,
      description: `Simulated payout withdrawal ${payout.providerRef}`,
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: "PAYOUT_REQUESTED",
      targetType: "Payout",
      targetId: payout.id,
      metadata: { amountMinor },
    });

    return payout;
  });
}
