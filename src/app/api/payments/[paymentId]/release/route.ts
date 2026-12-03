import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { releaseEligibleMilestonePayment } from "@/modules/payments/payment.service";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ paymentId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { paymentId } = await context.params;
    const updated = await releaseEligibleMilestonePayment(actor, paymentId);
    return apiSuccess(updated);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
