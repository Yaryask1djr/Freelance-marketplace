import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { listContractsForActor } from "@/modules/contracts/contract.service";

export async function GET() {
  try {
    const actor = await requireAuthActor();
    const contracts = await listContractsForActor(actor);
    return apiSuccess(contracts);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
