import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { updateUserByAdmin } from "@/modules/admin/admin.service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { userId } = await context.params;
    const body = await req.json();
    const updated = await updateUserByAdmin(actor, userId, body);
    return apiSuccess(updated);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
