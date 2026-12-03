import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import {
  getConversationMessages,
  sendPersistedMessage,
} from "@/modules/messaging/messaging.service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { id } = await context.params;
    const conv = await getConversationMessages(actor, id);
    return apiSuccess(conv);
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { id } = await context.params;
    const body = await req.json();
    const msg = await sendPersistedMessage(actor, id, body);
    return apiSuccess(msg, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
