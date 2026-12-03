import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { submitReport } from "@/modules/reports/report.service";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireAuthActor();
    const body = await req.json();
    const report = await submitReport(actor, body);
    return apiSuccess(report, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
