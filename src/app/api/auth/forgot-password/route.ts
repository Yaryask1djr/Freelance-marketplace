import { NextRequest } from "next/server";
import { z } from "zod";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { enforceRateLimitAsync } from "@/lib/rate-limit";
import { requestPasswordReset } from "@/modules/auth/auth.service";

const schema = z.object({ email: z.string().email() });

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    await enforceRateLimitAsync(`pwreset:${ip}`, 5, 60_000);
    const body = await req.json();
    const { email } = schema.parse(body);
    const res = await requestPasswordReset(email);
    return apiSuccess(res);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
