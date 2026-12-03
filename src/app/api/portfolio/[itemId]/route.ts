import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import {
  deletePortfolioItem,
  updatePortfolioItem,
} from "@/modules/profiles/profile.service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { itemId } = await context.params;
    const body = await req.json();
    const updated = await updatePortfolioItem(actor, itemId, body);
    return apiSuccess(updated);
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { itemId } = await context.params;
    const res = await deletePortfolioItem(actor, itemId);
    return apiSuccess(res);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
