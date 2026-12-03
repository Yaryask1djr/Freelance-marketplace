import { NextRequest } from "next/server";
import { z } from "zod";
import { apiErrorResponse, apiSuccess } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { requireAuthActor } from "@/modules/auth/policies";
import {
  getUserAccountSummary,
  upsertClientProfile,
  upsertFreelancerProfile,
} from "@/modules/profiles/profile.service";

const patchMeSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  clientProfile: z.record(z.unknown()).optional(),
  freelancerProfile: z.record(z.unknown()).optional(),
});

export async function GET() {
  try {
    const actor = await requireAuthActor();
    const summary = await getUserAccountSummary(actor.id);
    return apiSuccess(summary);
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireAuthActor();
    const body = patchMeSchema.parse(await req.json());

    if (body.name) {
      await prisma.user.update({
        where: { id: actor.id },
        data: { name: body.name },
      });
    }
    if (body.clientProfile) {
      await upsertClientProfile(actor, body.clientProfile as never);
    }
    if (body.freelancerProfile) {
      await upsertFreelancerProfile(actor, body.freelancerProfile as never);
    }

    const updated = await getUserAccountSummary(actor.id);
    return apiSuccess(updated);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
