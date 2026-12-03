import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { reviewSubmittedMilestone } from "@/modules/contracts/contract.service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ milestoneId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { milestoneId } = await context.params;
    const body = await req.json();
    const updated = await reviewSubmittedMilestone(actor, milestoneId, body);
    return apiSuccess(updated);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
