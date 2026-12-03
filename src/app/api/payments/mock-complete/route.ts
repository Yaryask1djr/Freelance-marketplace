import crypto from "crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { AppError, apiErrorResponse, apiSuccess } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { requireAuthActor } from "@/modules/auth/policies";
import { signMockWebhookPayload } from "@/modules/payments/payment.provider";
import { processPaymentWebhook } from "@/modules/payments/payment.service";

const schema = z.object({
  paymentId: z.string().min(1),
  outcome: z.enum(["SUCCEEDED", "FAILED"]),
});

/**
 * Development-only simulator endpoint invoked by the mock checkout page.
 * Generates a signed webhook payload and feeds it through the real webhook processor.
 */
export async function POST(req: NextRequest) {
  try {
    if (process.env.NODE_ENV === "production" || process.env.PAYMENT_MODE !== "mock") {
      throw new AppError("FORBIDDEN", "Mock checkout simulator is only enabled in development.");
    }

    const actor = await requireAuthActor();
    const { paymentId, outcome } = schema.parse(await req.json());

    const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new AppError("NOT_FOUND", "Payment not found.");
    if (payment.payerId !== actor.id) {
      throw new AppError("FORBIDDEN", "Only the payer can complete this mock checkout.");
    }

    const payload = JSON.stringify({
      eventId: `evt_mock_${crypto.randomUUID()}`,
      eventType: outcome === "SUCCEEDED" ? "payment.succeeded" : "payment.failed",
      providerRef: payment.providerRef,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
    });
    const signature = signMockWebhookPayload(payload);
    const result = await processPaymentWebhook(payload, signature);

    return apiSuccess({ ...result, contractId: payment.contractId });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
