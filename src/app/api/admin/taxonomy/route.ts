import { NextRequest } from "next/server";
import { z } from "zod";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { requireAuthActor } from "@/modules/auth/policies";
import { createCategoryOrSkill } from "@/modules/admin/admin.service";

const schema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("CATEGORY"),
    name: z.string().min(2).max(80),
    description: z.string().max(300).optional(),
  }),
  z.object({
    kind: z.literal("SKILL"),
    name: z.string().min(2).max(60),
    categoryId: z.string().optional(),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const actor = await requireAuthActor();
    const parsed = schema.parse(await req.json());
    const created = await createCategoryOrSkill(actor, parsed);
    return apiSuccess(created, 201);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
