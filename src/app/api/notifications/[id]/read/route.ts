import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { markNotificationRead } from "@/modules/notifications/notification.service";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { id } = await context.params;
    const updated = await markNotificationRead(actor.id, id);
    return apiSuccess(updated);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
