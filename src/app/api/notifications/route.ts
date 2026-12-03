import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import {
  listUserNotifications,
  markAllNotificationsRead,
} from "@/modules/notifications/notification.service";

export async function GET() {
  try {
    const actor = await requireAuthActor();
    const result = await listUserNotifications(actor.id);
    return apiSuccess(result);
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function POST() {
  try {
    const actor = await requireAuthActor();
    await markAllNotificationsRead(actor.id);
    return apiSuccess({ markedAll: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
