import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { registerUser, verifyEmailToken } from "@/modules/auth/auth.service";
import { createProject, updateProject } from "@/modules/projects/project.service";
import {
  acceptProposalAtomically,
  listProjectProposals,
  submitProposal,
} from "@/modules/proposals/proposal.service";
import {
  getContractForActor,
  reviewSubmittedMilestone,
  submitMilestoneDeliverable,
} from "@/modules/contracts/contract.service";
import {
  createMilestoneCheckout,
  getUserFinancialSummary,
  processPaymentWebhook,
  releaseEligibleMilestonePayment,
} from "@/modules/payments/payment.service";
import { signMockWebhookPayload } from "@/modules/payments/payment.provider";
import {
  getConversationMessages,
  sendPersistedMessage,
} from "@/modules/messaging/messaging.service";
import { createContractReview } from "@/modules/reviews/review.service";
import {
  openDispute,
  resolveDisputeAsOfficer,
} from "@/modules/disputes/dispute.service";
import { SessionActor } from "@/modules/auth/policies";
import { clearRateLimitBuckets } from "@/lib/rate-limit";

async function cleanDatabase() {
  await prisma.auditLog.deleteMany();
  await prisma.outboxEvent.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.message.deleteMany();
  await prisma.conversationMember.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.disputeEvidence.deleteMany();
  await prisma.dispute.deleteMany();
  await prisma.report.deleteMany();
  await prisma.review.deleteMany();
  await prisma.ledgerEntry.deleteMany();
  await prisma.ledgerAccount.deleteMany();
  await prisma.payout.deleteMany();
  await prisma.paymentEvent.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.deliverable.deleteMany();
  await prisma.milestone.deleteMany();
  await prisma.contract.deleteMany();
  await prisma.proposal.deleteMany();
  await prisma.savedProject.deleteMany();
  await prisma.projectSkill.deleteMany();
  await prisma.project.deleteMany();
  await prisma.portfolioAsset.deleteMany();
  await prisma.portfolioItem.deleteMany();
  await prisma.freelancerSkill.deleteMany();
  await prisma.freelancerProfile.deleteMany();
  await prisma.clientProfile.deleteMany();
  await prisma.verificationToken.deleteMany();
  await prisma.userRole.deleteMany();
  await prisma.user.deleteMany();
}

describe("Marketplace end-to-end transactional & security flows", () => {
  let clientActor: SessionActor;
  let freelancerActor: SessionActor;
  let secondFreelancerActor: SessionActor;
  let outsiderActor: SessionActor;
  let supportActor: SessionActor;

  beforeAll(async () => {
    clearRateLimitBuckets();
    await cleanDatabase();

    const c = await registerUser({
      name: "Test Client",
      email: "test-client@example.com",
      password: "Password123!",
      roles: ["CLIENT"],
    });
    if (c.verificationTokenDevPreview) {
      await verifyEmailToken(c.verificationTokenDevPreview);
    }
    clientActor = {
      id: c.id,
      email: c.email,
      name: c.name,
      roles: ["CLIENT"],
      status: "ACTIVE",
    };

    const f1 = await registerUser({
      name: "Test Freelancer",
      email: "test-freelancer@example.com",
      password: "Password123!",
      roles: ["FREELANCER"],
    });
    freelancerActor = {
      id: f1.id,
      email: f1.email,
      name: f1.name,
      roles: ["FREELANCER"],
      status: "ACTIVE",
    };

    const f2 = await registerUser({
      name: "Second Freelancer",
      email: "test-freelancer2@example.com",
      password: "Password123!",
      roles: ["FREELANCER"],
    });
    secondFreelancerActor = {
      id: f2.id,
      email: f2.email,
      name: f2.name,
      roles: ["FREELANCER"],
      status: "ACTIVE",
    };

    const out = await registerUser({
      name: "Outsider User",
      email: "outsider@example.com",
      password: "Password123!",
      roles: ["CLIENT", "FREELANCER"],
    });
    outsiderActor = {
      id: out.id,
      email: out.email,
      name: out.name,
      roles: ["CLIENT", "FREELANCER"],
      status: "ACTIVE",
    };

    const sup = await prisma.user.create({
      data: {
        email: "support-test@example.com",
        name: "Support Officer",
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
  });

  it("executes project -> proposals -> atomic hire -> milestone -> idempotent webhook -> release -> review -> dispute", async () => {
    // 1. Duplicate email registration rejected
    await expect(
      registerUser({
        name: "Duplicate",
        email: "test-client@example.com",
        password: "Password123!",
        roles: ["CLIENT"],
      })
    ).rejects.toThrow(/already exists/i);

    // 2. Create draft project, then publish
    const project = await createProject(clientActor, {
      title: "Build Secure Payroll API",
      description:
        "Implement payroll calculation, role-based access, and audit logging.",
      budgetType: "FIXED",
      currency: "NGN",
      budgetMin: 100_000,
      budgetMax: 200_000,
      experienceLevel: "EXPERT",
      durationLabel: "3 weeks",
      status: "DRAFT",
    });
    expect(project.status).toBe("DRAFT");

    // Cannot bid on draft project
    await expect(
      submitProposal(freelancerActor, project.id, {
        coverLetter: "I would love to build this payroll API for your team.",
        amountMinor: 150_000,
        currency: "NGN",
        estimatedDays: 14,
      })
    ).rejects.toThrow(/published/i);

    await updateProject(clientActor, project.id, { status: "PUBLISHED" });

    // Owner cannot self-bid
    await expect(
      submitProposal(
        { ...clientActor, roles: ["CLIENT", "FREELANCER"] },
        project.id,
        {
          coverLetter: "Trying to bid on my own project should fail.",
          amountMinor: 150_000,
          currency: "NGN",
          estimatedDays: 14,
        }
      )
    ).rejects.toThrow(/own project/i);

    // 3. Submit two competing proposals; duplicate by same freelancer fails
    const prop1 = await submitProposal(freelancerActor, project.id, {
      coverLetter:
        "Experienced backend engineer ready to deliver the payroll API cleanly.",
      amountMinor: 150_000,
      currency: "NGN",
      estimatedDays: 14,
    });
    await expect(
      submitProposal(freelancerActor, project.id, {
        coverLetter: "Second bid attempt on same project.",
        amountMinor: 140_000,
        currency: "NGN",
        estimatedDays: 12,
      })
    ).rejects.toThrow(/already submitted/i);

    const prop2 = await submitProposal(secondFreelancerActor, project.id, {
      coverLetter: "Competing proposal from second freelancer.",
      amountMinor: 160_000,
      currency: "NGN",
      estimatedDays: 16,
    });

    // Non-owner cannot list proposals
    await expect(listProjectProposals(outsiderActor, project.id)).rejects.toThrow(
      /Only the project owner/i
    );

    // 4. Atomic acceptance creates contract + rejects competing proposal
    const contract = await acceptProposalAtomically(clientActor, prop1.id);
    expect(contract.status).toBe("ACTIVE");
    expect(contract.milestones).toHaveLength(1);
    const milestone = contract.milestones[0]!;

    // Simultaneous / second acceptance attempt fails
    await expect(
      acceptProposalAtomically(clientActor, prop2.id)
    ).rejects.toThrow(/no longer open|not eligible/i);

    // Non-participant IDOR check on contract
    await expect(getContractForActor(outsiderActor, contract.id)).rejects.toThrow(
      /do not have access/i
    );

    // 5. Messaging isolation
    const authorizedContract = await getContractForActor(
      freelancerActor,
      contract.id
    );
    const convId = authorizedContract.conversations[0]!.id;
    await expect(
      getConversationMessages(outsiderActor, convId)
    ).rejects.toThrow(/not a member/i);

    await sendPersistedMessage(clientActor, convId, {
      body: "Milestone 1 is about to be funded.",
    });
    const conv = await getConversationMessages(freelancerActor, convId);
    expect(conv.messages).toHaveLength(1);

    // 6. Payment checkout + webhook verification + idempotency
    const checkout = await createMilestoneCheckout(clientActor, {
      milestoneId: milestone.id,
      idempotencyKey: "idem_test_key_001",
    });

    // Retry with same idempotency key returns same payment
    const retryCheckout = await createMilestoneCheckout(clientActor, {
      milestoneId: milestone.id,
      idempotencyKey: "idem_test_key_001",
    });
    expect(retryCheckout.payment.id).toBe(checkout.payment.id);

    const webhookBody = JSON.stringify({
      eventId: "evt_unique_001",
      eventType: "payment.succeeded",
      providerRef: checkout.payment.providerRef,
      amountMinor: checkout.payment.amountMinor,
      currency: checkout.payment.currency,
    });

    // Forged signature rejected
    await expect(
      processPaymentWebhook(webhookBody, "forged_signature")
    ).rejects.toThrow(/Invalid webhook signature/i);

    // Valid signature processes and credits USER_PENDING (not USER_AVAILABLE!)
    const validSig = signMockWebhookPayload(webhookBody);
    const wh1 = await processPaymentWebhook(webhookBody, validSig);
    expect(wh1.duplicate).toBe(false);

    // Duplicate webhook event does not double-credit
    const wh2 = await processPaymentWebhook(webhookBody, validSig);
    expect(wh2.duplicate).toBe(true);

    const pendingSummary = await getUserFinancialSummary(freelancerActor.id);
    expect(pendingSummary.pendingBalanceMinor).toBe(135_000); // 150,000 - 10% fee
    expect(pendingSummary.availableBalanceMinor).toBe(0);

    // 7. Deliverable submission -> revision -> resubmission -> approval -> release
    await submitMilestoneDeliverable(freelancerActor, milestone.id, {
      notes: "Initial deliverable v1 ready for check.",
    });

    // Freelancer cannot approve own milestone
    await expect(
      reviewSubmittedMilestone(freelancerActor, milestone.id, {
        decision: "APPROVE",
      })
    ).rejects.toThrow(/Only the contract client/i);

    await reviewSubmittedMilestone(clientActor, milestone.id, {
      decision: "REQUEST_REVISION",
      feedback: "Please add unit tests for edge cases.",
    });

    await submitMilestoneDeliverable(freelancerActor, milestone.id, {
      notes: "Added edge-case unit tests in v2.",
    });

    await reviewSubmittedMilestone(clientActor, milestone.id, {
      decision: "APPROVE",
    });

    await releaseEligibleMilestonePayment(clientActor, checkout.payment.id);
    const releasedSummary = await getUserFinancialSummary(freelancerActor.id);
    expect(releasedSummary.pendingBalanceMinor).toBe(0);
    expect(releasedSummary.availableBalanceMinor).toBe(135_000);

    // 8. Balanced ledger check (sum of all DEBITs == sum of all CREDITs)
    const allEntries = await prisma.ledgerEntry.findMany();
    const totalDebits = allEntries
      .filter((e) => e.direction === "DEBIT")
      .reduce((s, e) => s + e.amountMinor, 0);
    const totalCredits = allEntries
      .filter((e) => e.direction === "CREDIT")
      .reduce((s, e) => s + e.amountMinor, 0);
    expect(totalDebits).toBe(totalCredits);

    // 9. Reviews: one per reviewer per completed contract
    const completedContract = await getContractForActor(clientActor, contract.id);
    expect(completedContract.status).toBe("COMPLETED");

    await createContractReview(clientActor, {
      contractId: contract.id,
      rating: 5,
      comment: "Delivered clean code ahead of schedule.",
    });
    await expect(
      createContractReview(clientActor, {
        contractId: contract.id,
        rating: 4,
        comment: "Duplicate review should be rejected.",
      })
    ).rejects.toThrow(/already submitted/i);

    // 10. Dispute open & resolution by support officer creates audit log
    const dispute = await openDispute(clientActor, {
      contractId: contract.id,
      milestoneId: milestone.id,
      reason: "Post-delivery documentation check",
      description: "Need support officer verification of handoff documentation.",
    });
    await expect(
      resolveDisputeAsOfficer(outsiderActor, dispute.id, {
        status: "RESOLVED_FREELANCER",
        resolutionNotes: "Unauthorized attempt",
      })
    ).rejects.toThrow(/Required role/i);

    const resolved = await resolveDisputeAsOfficer(supportActor, dispute.id, {
      status: "RESOLVED_FREELANCER",
      resolutionNotes: "Documentation verified complete.",
      assignToSelf: true,
    });
    expect(resolved.status).toBe("RESOLVED_FREELANCER");

    const auditCount = await prisma.auditLog.count({
      where: { targetId: dispute.id, action: "DISPUTE_UPDATED" },
    });
    expect(auditCount).toBe(1);
  });
});
