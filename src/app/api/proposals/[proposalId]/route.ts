import { NextRequest } from "next/server";
import { z } from "zod";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { updateProposalStatusByClientOrFreelancer } from "@/modules/proposals/proposal.service";

const schema = z.object({
  action: z.enum(["SHORTLIST", "REJECT", "WITHDRAW"]),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ proposalId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { proposalId } = await context.params;
    const { action } = schema.parse(await req.json());
    const updated = await updateProposalStatusByClientOrFreelancer(
      actor,
      proposalId,
      action
    );
    return apiSuccess(updated);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
