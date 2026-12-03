import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { startMilestoneWork } from "@/modules/contracts/contract.service";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ milestoneId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { milestoneId } = await context.params;
    const updated = await startMilestoneWork(actor, milestoneId);
    return apiSuccess(updated);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
