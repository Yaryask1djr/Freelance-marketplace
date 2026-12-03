import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import {
  createOrFindConversation,
  listUserConversations,
} from "@/modules/messaging/messaging.service";

export async function GET() {
  try {
    const actor = await requireAuthActor();
    const conversations = await listUserConversations(actor.id);
    return apiSuccess(conversations);
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requireAuthActor();
    const body = await req.json();
    const conv = await createOrFindConversation(actor, body);
    return apiSuccess(conv, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
