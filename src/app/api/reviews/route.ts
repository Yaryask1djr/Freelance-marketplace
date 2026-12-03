import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { createContractReview } from "@/modules/reviews/review.service";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireAuthActor();
    const body = await req.json();
    const review = await createContractReview(actor, body);
    return apiSuccess(review, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
