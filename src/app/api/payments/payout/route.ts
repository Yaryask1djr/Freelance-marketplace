import { NextRequest } from "next/server";
import { z } from "zod";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { requestUserPayout } from "@/modules/payments/payment.service";

const schema = z.object({ amountMinor: z.number().int().positive() });

export async function POST(req: NextRequest) {
  try {
    const actor = await requireAuthActor();
    const { amountMinor } = schema.parse(await req.json());
    const payout = await requestUserPayout(actor, amountMinor);
    return apiSuccess(payout, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
