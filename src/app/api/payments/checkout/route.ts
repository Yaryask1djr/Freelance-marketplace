import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { createMilestoneCheckout } from "@/modules/payments/payment.service";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireAuthActor();
    const body = await req.json();
    const result = await createMilestoneCheckout(actor, body);
    return apiSuccess(result, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
