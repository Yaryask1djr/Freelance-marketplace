import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { toggleSavedProject } from "@/modules/projects/project.service";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { projectId } = await context.params;
    const result = await toggleSavedProject(actor, projectId);
    return apiSuccess(result);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
