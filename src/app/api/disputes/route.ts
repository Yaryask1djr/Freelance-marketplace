import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { openDispute } from "@/modules/disputes/dispute.service";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireAuthActor();
    const body = await req.json();
    const dispute = await openDispute(actor, body);
    return apiSuccess(dispute, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
