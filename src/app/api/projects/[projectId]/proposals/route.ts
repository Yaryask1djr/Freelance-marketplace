import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { enforceRateLimitAsync } from "@/lib/rate-limit";
import { requireAuthActor } from "@/modules/auth/policies";
import {
  listProjectProposals,
  submitProposal,
} from "@/modules/proposals/proposal.service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { projectId } = await context.params;
    const proposals = await listProjectProposals(actor, projectId);
    return apiSuccess(proposals);
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    await enforceRateLimitAsync(`proposal:${actor.id}`, 15, 60_000);
    const { projectId } = await context.params;
    const body = await req.json();
    const proposal = await submitProposal(actor, projectId, body);
    return apiSuccess(proposal, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
