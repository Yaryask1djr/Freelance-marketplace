import { NextRequest } from "next/server";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { createProject, listPublicProjects } from "@/modules/projects/project.service";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const result = await listPublicProjects({
      q: sp.get("q") ?? undefined,
      category: sp.get("category") ?? undefined,
      skill: sp.get("skill") ?? undefined,
      budgetType: sp.get("budgetType") ?? undefined,
      experienceLevel: sp.get("experienceLevel") ?? undefined,
      sort: (sp.get("sort") as "newest" | "budget_high" | "budget_low") ?? "newest",
      page: Number(sp.get("page") ?? "1") || 1,
      limit: Number(sp.get("limit") ?? "10") || 10,
    });
    return apiSuccess(result);
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requireAuthActor();
    const body = await req.json();
    const created = await createProject(actor, body);
    return apiSuccess(created, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
