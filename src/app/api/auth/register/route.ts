import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { registerUser } from "@/modules/auth/auth.service";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    enforceRateLimit(`register:${ip}`, 10, 60_000);
    const body = await req.json();
    const result = await registerUser(body);
    return apiSuccess(result, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
