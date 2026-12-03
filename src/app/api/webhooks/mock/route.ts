import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { processPaymentWebhook } from "@/modules/payments/payment.service";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-webhook-signature");
    const result = await processPaymentWebhook(rawBody, signature);
    return apiSuccess(result);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
