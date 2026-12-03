import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { getOptionalActor, requireAuthActor } from "@/modules/auth/policies";
import { getProjectDetail, updateProject } from "@/modules/projects/project.service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const actor = await getOptionalActor();
    const { projectId } = await context.params;
    const project = await getProjectDetail(projectId, actor);
    return apiSuccess(project);
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const actor = await requireAuthActor();
    const { projectId } = await context.params;
    const body = await req.json();
    const updated = await updateProject(actor, projectId, body);
    return apiSuccess(updated);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
