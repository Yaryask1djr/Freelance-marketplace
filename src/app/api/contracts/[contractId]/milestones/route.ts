import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { addMilestoneToContract } from "@/modules/contracts/contract.service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ contractId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { contractId } = await context.params;
    const body = await req.json();
    const milestone = await addMilestoneToContract(actor, contractId, body);
    return apiSuccess(milestone, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
