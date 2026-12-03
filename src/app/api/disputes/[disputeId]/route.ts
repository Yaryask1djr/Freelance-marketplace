import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import {
  addDisputeEvidence,
  resolveDisputeAsOfficer,
} from "@/modules/disputes/dispute.service";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ disputeId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { disputeId } = await context.params;
    const body = await req.json();
    const evidence = await addDisputeEvidence(actor, disputeId, body);
    return apiSuccess(evidence, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ disputeId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { disputeId } = await context.params;
    const body = await req.json();
    const updated = await resolveDisputeAsOfficer(actor, disputeId, body);
    return apiSuccess(updated);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
