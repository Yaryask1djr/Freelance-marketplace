import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { clearRateLimitBuckets } from "@/lib/rate-limit";
import { registerUser } from "@/modules/auth/auth.service";
import { SessionActor } from "@/modules/auth/policies";
import { createPortfolioItem, upsertClientProfile } from "@/modules/profiles/profile.service";
import { createProject, updateProject } from "@/modules/projects/project.service";
import {
  acceptProposalAtomically,
  submitProposal,
} from "@/modules/proposals/proposal.service";
import {
  reviewSubmittedMilestone,
  startMilestoneWork,
  submitMilestoneDeliverable,
} from "@/modules/contracts/contract.service";
import {
  createMilestoneCheckout,
  getUserFinancialSummary,
  processPaymentWebhook,
  releaseEligibleMilestonePayment,
  requestUserPayout,
} from "@/modules/payments/payment.service";
import { signMockWebhookPayload } from "@/modules/payments/payment.provider";
import {
  openDispute,
  resolveDisputeAsOfficer,
} from "@/modules/disputes/dispute.service";
import {
  enqueueOutboxEvent,
  processPendingOutboxEvents,
} from "@/modules/notifications/outbox.service";
import { updateUserByAdmin } from "@/modules/admin/admin.service";

async function cleanDb() {
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.outboxEvent.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.message.deleteMany(),
    prisma.conversationMember.deleteMany(),
    prisma.conversation.deleteMany(),
    prisma.disputeEvidence.deleteMany(),
    prisma.dispute.deleteMany(),
    prisma.report.deleteMany(),
    prisma.review.deleteMany(),
    prisma.ledgerEntry.deleteMany(),
    prisma.ledgerAccount.deleteMany(),
    prisma.payout.deleteMany(),
    prisma.paymentEvent.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.deliverable.deleteMany(),
    prisma.milestone.deleteMany(),
    prisma.contract.deleteMany(),
    prisma.proposal.deleteMany(),
    prisma.savedProject.deleteMany(),
    prisma.projectSkill.deleteMany(),
    prisma.project.deleteMany(),
    prisma.portfolioAsset.deleteMany(),
    prisma.portfolioItem.deleteMany(),
    prisma.freelancerSkill.deleteMany(),
    prisma.freelancerProfile.deleteMany(),
    prisma.clientProfile.deleteMany(),
    prisma.verificationToken.deleteMany(),
    prisma.userRole.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

describe("Audit remediation: security, concurrency, and financial integrity", () => {
  let clientActor: SessionActor;
  let freelancerActor: SessionActor;
  let supportActor: SessionActor;
  let adminActor: SessionActor;

  beforeAll(async () => {
    clearRateLimitBuckets();
    await cleanDb();

    const c = await registerUser({
      name: "Sec Client",
      email: "sec-client@example.com",
      password: "Password123!",
      roles: ["CLIENT"],
    });
    clientActor = {
      id: c.id,
      email: c.email,
      name: c.name,
      roles: ["CLIENT"],
      status: "ACTIVE",
    };

    const f = await registerUser({
      name: "Sec Freelancer",
      email: "sec-freelancer@example.com",
      password: "Password123!",
      roles: ["FREELANCER"],
    });
    freelancerActor = {
      id: f.id,
      email: f.email,
      name: f.name,
      roles: ["FREELANCER"],
      status: "ACTIVE",
    };

    const sup = await prisma.user.create({
      data: {
        email: "sec-support@example.com",
        name: "Sec Support",
        status: "ACTIVE",
        roles: { create: [{ role: "SUPPORT" }] },
      },
    });
    supportActor = {
      id: sup.id,
      email: sup.email,
      name: sup.name,
      roles: ["SUPPORT"],
      status: "ACTIVE",
    };

    const adm = await prisma.user.create({
      data: {
        email: "sec-admin@example.com",
        name: "Sec Admin",
        status: "ACTIVE",
        roles: { create: [{ role: "ADMIN" }] },
      },
    });
    adminActor = {
      id: adm.id,
      email: adm.email,
      name: adm.name,
      roles: ["ADMIN"],
      status: "ACTIVE",
    };
  });

  it("blocks stored XSS javascript: URLs in portfolio and client profiles", async () => {
    await expect(
      upsertClientProfile(clientActor, {
        displayName: "Sec Client",
        website: "javascript:alert(document.cookie)",
      })
    ).rejects.toThrow(/http/i);

    await expect(
      createPortfolioItem(freelancerActor, {
        title: "XSS Test Portfolio",
        summary: "Attempting unsafe javascript URL rejection.",
        projectUrl: "javascript:alert(1)",
        isPublished: true,
      })
    ).rejects.toThrow(/http/i);
  });

  it("prevents support officers from editing client project copy and prevents admin self-lockout", async () => {
    const project = await createProject(clientActor, {
      title: "Support Scope Test Project",
      description: "Testing that support officers can only moderate status.",
      budgetType: "FIXED",
      currency: "NGN",
      budgetMin: 50_000,
      budgetMax: 100_000,
      experienceLevel: "INTERMEDIATE",
      durationLabel: "2 weeks",
      status: "PUBLISHED",
    });

    await expect(
      updateProject(supportActor, project.id, { title: "Tampered Title" })
    ).rejects.toThrow(/Support officers/i);

    const moderated = await updateProject(supportActor, project.id, {
      status: "PAUSED",
    });
    expect(moderated.status).toBe("PAUSED");

    await expect(
      updateUserByAdmin(adminActor, adminActor.id, { status: "SUSPENDED" })
    ).rejects.toThrow(/cannot suspend themselves/i);

    await expect(
      updateUserByAdmin(adminActor, adminActor.id, { roles: ["CLIENT"] })
    ).rejects.toThrow(/own ADMIN role/i);
  });

  it("blocks concurrent double-release, concurrent double-payout, duplicate funding, and posts refund ledger reversals", async () => {
    const project = await createProject(clientActor, {
      title: "Concurrency & Refund Audit Project",
      description: "Two-milestone contract verifying atomic release, payout, and refund.",
      budgetType: "FIXED",
      currency: "NGN",
      budgetMin: 200_000,
      budgetMax: 200_000,
      experienceLevel: "EXPERT",
      durationLabel: "2 weeks",
      status: "PUBLISHED",
    });

    const proposal = await submitProposal(freelancerActor, project.id, {
      coverLetter: "Two-milestone proposal for financial concurrency testing.",
      amountMinor: 200_000,
      currency: "NGN",
      estimatedDays: 14,
      proposedMilestones: [
        { title: "Milestone A", amountMinor: 100_000 },
        { title: "Milestone B", amountMinor: 100_000 },
      ],
    });

    const contract = await acceptProposalAtomically(clientActor, proposal.id);
    const msA = contract.milestones[0]!;
    const msB = contract.milestones[1]!;

    // Fund Milestone A
    const checkoutA = await createMilestoneCheckout(clientActor, {
      milestoneId: msA.id,
      idempotencyKey: "audit_idem_msA",
    });
    const bodyA = JSON.stringify({
      eventId: "evt_audit_msA",
      eventType: "payment.succeeded",
      providerRef: checkoutA.payment.providerRef,
      amountMinor: checkoutA.payment.amountMinor,
      currency: checkoutA.payment.currency,
    });
    await processPaymentWebhook(bodyA, signMockWebhookPayload(bodyA));

    // Duplicate checkout on already-funded Milestone A must be rejected in both FUNDED and IN_PROGRESS states
    await expect(
      createMilestoneCheckout(clientActor, { milestoneId: msA.id })
    ).rejects.toThrow(/does not require funding/i);

    await startMilestoneWork(freelancerActor, msA.id);
    await expect(
      createMilestoneCheckout(clientActor, { milestoneId: msA.id })
    ).rejects.toThrow(/already has a verified payment/i);

    // Deliver & approve Milestone A
    await submitMilestoneDeliverable(freelancerActor, msA.id, {
      notes: "Milestone A deliverable completed.",
    });
    await reviewSubmittedMilestone(clientActor, msA.id, { decision: "APPROVE" });

    // Concurrent double-release must succeed ONCE and fail ONCE
    const releaseResults = await Promise.allSettled([
      releaseEligibleMilestonePayment(clientActor, checkoutA.payment.id),
      releaseEligibleMilestonePayment(clientActor, checkoutA.payment.id),
    ]);
    const releaseFulfilled = releaseResults.filter((r) => r.status === "fulfilled");
    const releaseRejected = releaseResults.filter((r) => r.status === "rejected");
    expect(releaseFulfilled).toHaveLength(1);
    expect(releaseRejected).toHaveLength(1);

    // Concurrent double-payout exceeding balance must succeed ONCE and fail ONCE
    // Net available for Milestone A = 90,000 minor units
    const payoutResults = await Promise.allSettled([
      requestUserPayout(freelancerActor, 70_000),
      requestUserPayout(freelancerActor, 70_000),
    ]);
    const payoutFulfilled = payoutResults.filter((r) => r.status === "fulfilled");
    const payoutRejected = payoutResults.filter((r) => r.status === "rejected");
    expect(payoutFulfilled).toHaveLength(1);
    expect(payoutRejected).toHaveLength(1);

    const summaryAfterPayout = await getUserFinancialSummary(freelancerActor.id);
    expect(summaryAfterPayout.availableBalanceMinor).toBe(20_000);

    // Fund Milestone B, then dispute and resolve in Client's favor -> must unwind USER_PENDING
    const checkoutB = await createMilestoneCheckout(clientActor, {
      milestoneId: msB.id,
      idempotencyKey: "audit_idem_msB",
    });
    const bodyB = JSON.stringify({
      eventId: "evt_audit_msB",
      eventType: "payment.succeeded",
      providerRef: checkoutB.payment.providerRef,
      amountMinor: checkoutB.payment.amountMinor,
      currency: checkoutB.payment.currency,
    });
    await processPaymentWebhook(bodyB, signMockWebhookPayload(bodyB));

    const summaryDuringHold = await getUserFinancialSummary(freelancerActor.id);
    expect(summaryDuringHold.pendingBalanceMinor).toBe(90_000);

    const dispute = await openDispute(clientActor, {
      contractId: contract.id,
      milestoneId: msB.id,
      reason: "Milestone B abandoned",
      description: "Freelancer could not deliver Milestone B; requesting refund.",
    });

    await resolveDisputeAsOfficer(supportActor, dispute.id, {
      status: "RESOLVED_CLIENT",
      resolutionNotes: "Refund authorized to client.",
      assignToSelf: true,
    });

    const summaryAfterRefund = await getUserFinancialSummary(freelancerActor.id);
    expect(summaryAfterRefund.pendingBalanceMinor).toBe(0);

    const updatedContract = await prisma.contract.findUniqueOrThrow({
      where: { id: contract.id },
    });
    // Milestone A is RELEASED and Milestone B is CANCELLED => Contract is COMPLETED (not blindly ACTIVE)
    expect(updatedContract.status).toBe("COMPLETED");

    // Global ledger balance invariant: total DEBITs == total CREDITs
    const entries = await prisma.ledgerEntry.findMany();
    const debits = entries
      .filter((e) => e.direction === "DEBIT")
      .reduce((s, e) => s + e.amountMinor, 0);
    const credits = entries
      .filter((e) => e.direction === "CREDIT")
      .reduce((s, e) => s + e.amountMinor, 0);
    expect(debits).toBe(credits);
  });

  it("blocks cross-contract dispute IDOR, duplicate milestone webhook credit, multi-currency payout mixing, and concurrent outbox duplication", async () => {
    // 1. Register an unrelated participant with their own contract & milestone
    const otherClientReg = await registerUser({
      name: "Other Client",
      email: "other-client-idor@example.com",
      password: "Password123!",
      roles: ["CLIENT"],
    });
    const otherClient: SessionActor = {
      id: otherClientReg.id,
      email: otherClientReg.email,
      name: otherClientReg.name,
      roles: ["CLIENT"],
      status: "ACTIVE",
    };

    const projA = await createProject(clientActor, {
      title: "Contract A USD Isolation",
      description: "USD project validating currency isolation and duplicate payment protection.",
      budgetType: "FIXED",
      currency: "USD",
      budgetMin: 10_000,
      budgetMax: 10_000,
      experienceLevel: "EXPERT",
      durationLabel: "1 week",
      status: "PUBLISHED",
    });
    const propA = await submitProposal(freelancerActor, projA.id, {
      coverLetter: "Delivering USD isolated contract safely and thoroughly.",
      amountMinor: 10_000,
      currency: "USD",
      estimatedDays: 7,
    });
    const contractA = await acceptProposalAtomically(clientActor, propA.id);
    const msA = contractA.milestones[0]!;

    const projB = await createProject(otherClient, {
      title: "Contract B Target Milestone",
      description: "Separate contract whose milestone must not be disputable from Contract A.",
      budgetType: "FIXED",
      currency: "NGN",
      budgetMin: 50_000,
      budgetMax: 50_000,
      experienceLevel: "INTERMEDIATE",
      durationLabel: "1 week",
      status: "PUBLISHED",
    });
    const propB = await submitProposal(freelancerActor, projB.id, {
      coverLetter: "Proposal for separate target contract B milestone.",
      amountMinor: 50_000,
      currency: "NGN",
      estimatedDays: 7,
    });
    const contractB = await acceptProposalAtomically(otherClient, propB.id);
    const foreignMilestoneId = contractB.milestones[0]!.id;

    // Cross-contract IDOR: clientActor cannot dispute contractB's milestone via contractA
    await expect(
      openDispute(clientActor, {
        contractId: contractA.id,
        milestoneId: foreignMilestoneId,
        reason: "Attempt cross-contract milestone dispute",
        description: "Attempting to freeze another contract milestone via foreign ID.",
      })
    ).rejects.toThrow(/different contract/i);

    const untouchedForeign = await prisma.milestone.findUniqueOrThrow({
      where: { id: foreignMilestoneId },
    });
    expect(untouchedForeign.status).toBe("PENDING");

    // 2. Multi-payment / duplicate webhook protection for the same milestone
    const checkout1 = await createMilestoneCheckout(clientActor, {
      milestoneId: msA.id,
      idempotencyKey: "usd_idem_1",
    });
    // Subsequent checkout call without idempotencyKey reuses the pending session rather than creating a second Payment
    const checkoutReused = await createMilestoneCheckout(clientActor, {
      milestoneId: msA.id,
    });
    expect(checkoutReused.payment.id).toBe(checkout1.payment.id);

    // Even if a competing pre-existing Payment row existed at DB level, duplicate payment.succeeded must be blocked
    const roguePayment = await prisma.payment.create({
      data: {
        contractId: contractA.id,
        milestoneId: msA.id,
        payerId: clientActor.id,
        payeeId: freelancerActor.id,
        amountMinor: 10_000,
        platformFeeMinor: 1_000,
        netAmountMinor: 9_000,
        currency: "USD",
        feePolicyVersion: "v1-10pct",
        provider: "mock",
        providerRef: "mock_pay_rogue_dup",
        idempotencyKey: "rogue_dup_idem_key",
        status: "PENDING_PROVIDER_CONFIRMATION",
      },
    });

    const whPrimary = JSON.stringify({
      eventId: "evt_usd_primary",
      eventType: "payment.succeeded",
      providerRef: checkout1.payment.providerRef,
      amountMinor: 10_000,
      currency: "USD",
    });
    await processPaymentWebhook(whPrimary, signMockWebhookPayload(whPrimary));

    const whDuplicatePay = JSON.stringify({
      eventId: "evt_usd_duplicate_payment",
      eventType: "payment.succeeded",
      providerRef: roguePayment.providerRef,
      amountMinor: 10_000,
      currency: "USD",
    });
    await processPaymentWebhook(
      whDuplicatePay,
      signMockWebhookPayload(whDuplicatePay)
    );

    const updatedRogue = await prisma.payment.findUniqueOrThrow({
      where: { id: roguePayment.id },
    });
    expect(updatedRogue.status).toBe("REVERSED");

    const usdPending = await getUserFinancialSummary(freelancerActor.id, "USD");
    expect(usdPending.pendingBalanceMinor).toBe(9_000);

    // 3. Multi-currency balance isolation: USD earnings must not credit NGN available balance
    await startMilestoneWork(freelancerActor, msA.id);
    await submitMilestoneDeliverable(freelancerActor, msA.id, {
      notes: "Completed USD deliverable ready for approval.",
    });
    await reviewSubmittedMilestone(clientActor, msA.id, { decision: "APPROVE" });
    await releaseEligibleMilestonePayment(clientActor, checkout1.payment.id);

    const usdSummary = await getUserFinancialSummary(freelancerActor.id, "USD");
    const ngnSummary = await getUserFinancialSummary(freelancerActor.id, "NGN");
    expect(usdSummary.availableBalanceMinor).toBe(9_000);
    // Freelancer's previous NGN balance was 20,000 before USD contract (unchanged)
    expect(ngnSummary.availableBalanceMinor).toBe(20_000);

    // Attempting NGN payout larger than NGN balance (20,000) fails even though USD (9,000) exists
    await expect(
      requestUserPayout(freelancerActor, 25_000, "NGN")
    ).rejects.toThrow(/exceeds your available balance/i);

    const usdPayout = await requestUserPayout(freelancerActor, 5_000, "USD");
    expect(usdPayout.currency).toBe("USD");
    expect(
      (await getUserFinancialSummary(freelancerActor.id, "USD")).availableBalanceMinor
    ).toBe(4_000);

    // 4. Concurrent outbox processing claims events atomically (only 1 notification emitted)
    await prisma.notification.deleteMany({ where: { userId: otherClient.id } });
    await enqueueOutboxEvent(prisma, "CONCURRENT_OUTBOX_TEST", {
      userId: otherClient.id,
      notificationType: "SYSTEM",
      title: "Atomic Outbox Claim Check",
      body: "Must be delivered exactly once.",
    });
    await Promise.all([
      processPendingOutboxEvents(),
      processPendingOutboxEvents(),
      processPendingOutboxEvents(),
    ]);
    const deliveredCount = await prisma.notification.count({
      where: { userId: otherClient.id, title: "Atomic Outbox Claim Check" },
    });
    expect(deliveredCount).toBe(1);
  });
});
