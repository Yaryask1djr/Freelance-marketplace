import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { updateReportStatus } from "@/modules/reports/report.service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ reportId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { reportId } = await context.params;
    const body = await req.json();
    const updated = await updateReportStatus(actor, reportId, body);
    return apiSuccess(updated);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
