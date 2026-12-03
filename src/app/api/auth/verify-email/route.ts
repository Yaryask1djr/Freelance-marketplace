import { NextRequest } from "next/server";
import { z } from "zod";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { verifyEmailToken } from "@/modules/auth/auth.service";

const schema = z.object({ token: z.string().min(16) });

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { token } = schema.parse(body);
    const res = await verifyEmailToken(token);
    return apiSuccess(res);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
