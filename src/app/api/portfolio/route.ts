import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { createPortfolioItem } from "@/modules/profiles/profile.service";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireAuthActor();
    const body = await req.json();
    const item = await createPortfolioItem(actor, body);
    return apiSuccess(item, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
