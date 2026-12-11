import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import {
  DEFAULT_CURRENCY,
  FEE_POLICY_VERSION,
  LedgerAccountType,
  SUPPORTED_CURRENCIES,
  SupportedCurrency,
} from "@/lib/constants";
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

// In-process per-user mutex to serialize payout withdrawals and prevent concurrent overdrafts.
// Note: In a multi-instance deployment, pair with PostgreSQL SELECT ... FOR UPDATE or Redis lock.
const userPayoutLocks = new Map<string, Promise<unknown>>();

async function withUserPayoutLock<T>(
  userId: string,
  fn: () => Promise<T>
): Promise<T> {
  const prev = userPayoutLocks.get(userId) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => gate);
  userPayoutLocks.set(userId, chained);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (userPayoutLocks.get(userId) === chained) {
      userPayoutLocks.delete(userId);
    }
  }
}

export function isPostgresDatasource(): boolean {
  const url = process.env.DATABASE_URL ?? "";
  return url.startsWith("postgres://") || url.startsWith("postgresql://");
}

async function lockRowForUpdateIfPostgres(
  tx: Prisma.TransactionClient,
  tableName: "User" | "Payment",
  rowId: string
): Promise<void> {
  if (!isPostgresDatasource()) return;
  if (tableName === "User") {
    await tx.$executeRaw`SELECT id FROM "User" WHERE id = ${rowId} FOR UPDATE`;
  } else {
    await tx.$executeRaw`SELECT id FROM "Payment" WHERE id = ${rowId} FOR UPDATE`;
  }
}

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

/**
 * Unwinds pending hold and clearing ledger entries when a funded/disputed payment is refunded.
 */
export async function postRefundLedgerReversal(
  tx: Prisma.TransactionClient,
  payment: {
    id: string;
    contractId: string;
    payeeId: string;
    amountMinor: number;
    netAmountMinor: number;
    currency: string;
    status: string;
  }
) {
  const alreadyReversed = await tx.ledgerEntry.findFirst({
    where: { paymentId: payment.id, reference: `REFUND-HOLD-${payment.id}` },
  });
  if (alreadyReversed) return;

  const hasFundingEntries = await tx.ledgerEntry.findFirst({
    where: { paymentId: payment.id, reference: `FUND-${payment.id}` },
  });
  if (!hasFundingEntries) return;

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
    debitAccountId: freelancerPendingAcct.id,
    creditAccountId: holdingAcct.id,
    amountMinor: payment.netAmountMinor,
    currency: payment.currency,
    paymentId: payment.id,
    contractId: payment.contractId,
    reference: `REFUND-HOLD-${payment.id}`,
    description: `Refund reversal from freelancer pending balance`,
  });

  await postBalancedLedgerPair(tx, {
    debitAccountId: holdingAcct.id,
    creditAccountId: clearingAcct.id,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    paymentId: payment.id,
    contractId: payment.contractId,
    reference: `REFUND-CLEAR-${payment.id}`,
    description: `Refund returned through clearing account`,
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

  // Prevent duplicate funding on an already-funded milestone
  const existingFunded = await prisma.payment.findFirst({
    where: {
      milestoneId: milestone.id,
      status: {
        in: [
          "FUNDS_RECORDED",
          "ELIGIBLE_FOR_RELEASE",
          "TRANSFER_PENDING",
          "TRANSFERRED",
          "SUCCEEDED",
        ],
      },
    },
  });
  if (existingFunded) {
    throw new AppError(
      "CONFLICT",
      "This milestone already has a verified payment recorded."
    );
  }

  // Reuse an active pending checkout session rather than spawning competing Payment rows
  const existingPending = await prisma.payment.findFirst({
    where: {
      milestoneId: milestone.id,
      payerId: actor.id,
      status: "PENDING_PROVIDER_CONFIRMATION",
    },
    orderBy: { createdAt: "desc" },
  });
  if (existingPending) {
    return {
      payment: existingPending,
      checkoutUrl: `/payments/mock-checkout?paymentId=${encodeURIComponent(
        existingPending.id
      )}&ref=${encodeURIComponent(existingPending.providerRef)}`,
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
        return;
      }
      throw err;
    }

    if (verified.eventType === "payment.succeeded") {
      if (
        ["FUNDS_RECORDED", "ELIGIBLE_FOR_RELEASE", "TRANSFERRED"].includes(
          payment.status
        )
      ) {
        return;
      }

      if (payment.milestoneId) {
        const priorMilestoneFunding = await tx.payment.findFirst({
          where: {
            milestoneId: payment.milestoneId,
            id: { not: payment.id },
            status: {
              in: [
                "FUNDS_RECORDED",
                "ELIGIBLE_FOR_RELEASE",
                "TRANSFER_PENDING",
                "TRANSFERRED",
                "SUCCEEDED",
              ],
            },
          },
          select: { id: true },
        });
        if (priorMilestoneFunding) {
          await tx.payment.updateMany({
            where: {
              id: payment.id,
              status: { in: ["CREATED", "PENDING_PROVIDER_CONFIRMATION"] },
            },
            data: { status: "REVERSED" },
          });
          await writeAuditLog(tx, {
            actorId: null,
            action: "DUPLICATE_PAYMENT_BLOCKED",
            targetType: "Payment",
            targetId: payment.id,
            metadata: {
              milestoneId: payment.milestoneId,
              existingPaymentId: priorMilestoneFunding.id,
            },
          });
          return;
        }
      }

      const nextPaymentStatus =
        payment.milestone?.status === "APPROVED"
          ? "ELIGIBLE_FOR_RELEASE"
          : "FUNDS_RECORDED";

      const updatedCount = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: { in: ["CREATED", "PENDING_PROVIDER_CONFIRMATION", "SUCCEEDED"] },
        },
        data: { status: nextPaymentStatus },
      });
      if (updatedCount.count !== 1) return;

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
      await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: { in: ["CREATED", "PENDING_PROVIDER_CONFIRMATION"] },
        },
        data: { status: "FAILED" },
      });
    } else if (verified.eventType === "payment.refunded") {
      const refunded = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: {
            in: [
              "FUNDS_RECORDED",
              "ELIGIBLE_FOR_RELEASE",
              "DISPUTED",
              "REFUND_PENDING",
            ],
          },
        },
        data: { status: "REFUNDED" },
      });
      if (refunded.count === 1) {
        await postRefundLedgerReversal(tx, payment);
      }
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
 * to USER_AVAILABLE using a conditional update inside a transaction to prevent double-release.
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
    await lockRowForUpdateIfPostgres(tx, "Payment", payment.id);
    const claim = await tx.payment.updateMany({
      where: {
        id: payment.id,
        status: { in: ["ELIGIBLE_FOR_RELEASE", "FUNDS_RECORDED"] },
      },
      data: { status: transfer.status },
    });
    if (claim.count !== 1) {
      throw new AppError(
        "CONFLICT",
        "Payment was already released or changed state concurrently."
      );
    }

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

    return tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
  });

  await processPendingOutboxEvents();
  return updated;
}

async function computeAccountBalancesInDb(
  db: Prisma.TransactionClient | typeof prisma,
  userId: string,
  currency: SupportedCurrency = DEFAULT_CURRENCY
): Promise<Record<string, number>> {
  const accounts = await db.ledgerAccount.findMany({
    where: { userId, currency },
    select: { id: true, accountType: true },
  });
  if (accounts.length === 0) return {};

  const grouped = await db.ledgerEntry.groupBy({
    by: ["ledgerAccountId", "direction"],
    where: { ledgerAccountId: { in: accounts.map((a) => a.id) } },
    _sum: { amountMinor: true },
  });

  const byId = new Map(accounts.map((a) => [a.id, a.accountType]));
  const balances: Record<string, number> = {};
  for (const row of grouped) {
    const type = byId.get(row.ledgerAccountId);
    if (!type) continue;
    const amt = row._sum.amountMinor ?? 0;
    balances[type] =
      (balances[type] ?? 0) + (row.direction === "CREDIT" ? amt : -amt);
  }
  return balances;
}

export async function getUserFinancialSummary(
  userId: string,
  currency: SupportedCurrency = DEFAULT_CURRENCY
) {
  const [balances, payments, payouts] = await Promise.all([
    computeAccountBalancesInDb(prisma, userId, currency),
    prisma.payment.findMany({
      where: { OR: [{ payerId: userId }, { payeeId: userId }] },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        contract: { select: { id: true, title: true } },
        milestone: { select: { id: true, title: true } },
      },
    }),
    prisma.payout.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return {
    currency,
    availableBalanceMinor: balances["USER_AVAILABLE"] ?? 0,
    pendingBalanceMinor: balances["USER_PENDING"] ?? 0,
    payments,
    payouts,
  };
}

export async function requestUserPayout(
  actor: SessionActor,
  amountMinor: number,
  currency: SupportedCurrency = DEFAULT_CURRENCY
) {
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    throw new AppError("VALIDATION_ERROR", "Payout amount must be a positive integer.");
  }
  if (!SUPPORTED_CURRENCIES.includes(currency)) {
    throw new AppError("VALIDATION_ERROR", "Unsupported payout currency.");
  }

  return withUserPayoutLock(actor.id, () =>
    prisma.$transaction(async (tx) => {
      await lockRowForUpdateIfPostgres(tx, "User", actor.id);
      const balances = await computeAccountBalancesInDb(tx, actor.id, currency);
      const availableMinor = balances["USER_AVAILABLE"] ?? 0;
      if (amountMinor > availableMinor) {
        throw new AppError(
          "CONFLICT",
          "Requested payout exceeds your available balance. Pending funds cannot be withdrawn."
        );
      }

      const availableAcct = await getOrCreateLedgerAccount(tx, {
        userId: actor.id,
        accountType: "USER_AVAILABLE",
        currency,
      });
      const clearingAcct = await getOrCreateLedgerAccount(tx, {
        userId: null,
        accountType: "PROVIDER_CLEARING",
        currency,
      });

      const payout = await tx.payout.create({
        data: {
          userId: actor.id,
          amountMinor,
          currency,
          provider: process.env.PAYMENT_MODE ?? "mock",
          providerRef: `mock_payout_${crypto.randomUUID()}`,
          status: "PAID",
        },
      });

      await postBalancedLedgerPair(tx, {
        debitAccountId: availableAcct.id,
        creditAccountId: clearingAcct.id,
        amountMinor,
        currency,
        reference: `PAYOUT-${payout.id}`,
        description: `Simulated payout withdrawal ${payout.providerRef}`,
      });

      await writeAuditLog(tx, {
        actorId: actor.id,
        action: "PAYOUT_REQUESTED",
        targetType: "Payout",
        targetId: payout.id,
        metadata: { amountMinor, currency },
      });

      return payout;
    })
  );
}
