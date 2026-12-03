import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { getContractForActor } from "@/modules/contracts/contract.service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ contractId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { contractId } = await context.params;
    const contract = await getContractForActor(actor, contractId);
    return apiSuccess(contract);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
