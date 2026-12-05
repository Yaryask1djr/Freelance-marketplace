import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { AppError, apiErrorResponse } from "@/lib/errors";
import { readStoredFile, verifySignedFileToken } from "@/lib/storage";
import { requireAuthActor } from "@/modules/auth/policies";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  try {
    await requireAuthActor();
    const { key } = await context.params;
    const exp = req.nextUrl.searchParams.get("exp");
    const sig = req.nextUrl.searchParams.get("sig");

    if (!verifySignedFileToken(key, exp, sig)) {
      throw new AppError("FORBIDDEN", "Invalid or expired file access signature.");
    }

    const buffer = await readStoredFile(key);
    const ext = path.extname(key).toLowerCase();
    const isInlineSafe = [".png", ".jpg", ".jpeg", ".webp", ".pdf"].includes(ext);
    const contentType =
      ext === ".png"
        ? "image/png"
        : ext === ".jpg" || ext === ".jpeg"
        ? "image/jpeg"
        : ext === ".webp"
        ? "image/webp"
        : ext === ".pdf"
        ? "application/pdf"
        : "application/octet-stream";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `${
          isInlineSafe ? "inline" : "attachment"
        }; filename="${path.basename(key)}"`,
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
