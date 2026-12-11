import { NextRequest } from "next/server";
import { AppError, apiErrorResponse, apiSuccess } from "@/lib/errors";
import { enforceRateLimitAsync } from "@/lib/rate-limit";
import { createSignedFileUrl, saveValidatedUpload } from "@/lib/storage";
import { requireAuthActor } from "@/modules/auth/policies";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireAuthActor();
    await enforceRateLimitAsync(`upload:${actor.id}`, 20, 60_000);

    const formData = await req.formData();
    const file = formData.get("file");
    const scope = (formData.get("scope") as string) || "deliverable";

    if (!(file instanceof File)) {
      throw new AppError("VALIDATION_ERROR", "Missing upload file.");
    }
    if (
      !["portfolio", "project", "deliverable", "dispute", "message"].includes(
        scope
      )
    ) {
      throw new AppError("VALIDATION_ERROR", "Invalid upload scope.");
    }

    const arrayBuffer = await file.arrayBuffer();
    const saved = await saveValidatedUpload({
      fileName: file.name,
      mimeType: file.type,
      buffer: Buffer.from(arrayBuffer),
      scope: scope as
        | "portfolio"
        | "project"
        | "deliverable"
        | "dispute"
        | "message",
    });

    return apiSuccess(
      {
        ...saved,
        signedUrl: createSignedFileUrl(saved.fileKey),
      },
      201
    );
  } catch (err) {
    return apiErrorResponse(err);
  }
}
