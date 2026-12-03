import { NextRequest } from "next/server";
import { z } from "zod";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { resetPasswordWithToken } from "@/modules/auth/auth.service";

const schema = z.object({
  token: z.string().min(16),
  password: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { token, password } = schema.parse(body);
    const res = await resetPasswordWithToken(token, password);
    return apiSuccess(res);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
