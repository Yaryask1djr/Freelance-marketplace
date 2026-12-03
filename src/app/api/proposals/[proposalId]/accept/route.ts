import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { acceptProposalAtomically } from "@/modules/proposals/proposal.service";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ proposalId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { proposalId } = await context.params;
    const contract = await acceptProposalAtomically(actor, proposalId);
    return apiSuccess(contract, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
