import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { AppError } from "./errors";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTENSIONS: Record<string, string[]> = {
  ".png": ["image/png"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".webp": ["image/webp"],
  ".pdf": ["application/pdf"],
  ".zip": ["application/zip", "application/x-zip-compressed"],
  ".txt": ["text/plain"],
  ".md": ["text/markdown", "text/plain"],
};

function getStorageDir(): string {
  const configured = process.env.STORAGE_LOCAL_DIR ?? "./storage/uploads";
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), configured);
}

function getSigningSecret(): string {
  const secret = process.env.STORAGE_SIGNED_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("STORAGE_SIGNED_SECRET must be set in production");
  }
  return "dev-storage-signing-secret-change-in-prod";
}

function validateFileSignature(ext: string, buffer: Buffer): boolean {
  if (buffer.length < 4) return ext === ".txt" || ext === ".md";
  if (ext === ".png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (ext === ".jpg" || ext === ".jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === ".pdf") {
    return buffer.subarray(0, 4).toString("ascii") === "%PDF";
  }
  if (ext === ".zip") {
    return buffer[0] === 0x50 && buffer[1] === 0x4b;
  }
  if (ext === ".webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (ext === ".txt" || ext === ".md") {
    // Reject null bytes in text files
    return !buffer.includes(0);
  }
  return false;
}

export async function saveValidatedUpload(params: {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  scope: "portfolio" | "project" | "deliverable" | "dispute" | "message";
}): Promise<{
  fileKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}> {
  const cleanName = path.basename(params.fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
  const ext = path.extname(cleanName).toLowerCase();

  const allowedMimes = ALLOWED_EXTENSIONS[ext];
  if (!allowedMimes || !allowedMimes.includes(params.mimeType)) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Unsupported file extension or MIME type (${ext || "none"} / ${params.mimeType}).`
    );
  }

  if (params.buffer.length === 0 || params.buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new AppError(
      "VALIDATION_ERROR",
      `File size must be between 1 byte and ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB.`
    );
  }

  if (!validateFileSignature(ext, params.buffer)) {
    throw new AppError("VALIDATION_ERROR", "File content signature does not match file extension.");
  }

  const fileKey = `${params.scope}-${crypto.randomUUID()}${ext}`;
  const storageDir = getStorageDir();
  await fs.mkdir(storageDir, { recursive: true });
  await fs.writeFile(path.join(storageDir, fileKey), params.buffer);

  return {
    fileKey,
    fileName: cleanName,
    mimeType: params.mimeType,
    sizeBytes: params.buffer.length,
  };
}

export function createSignedFileUrl(fileKey: string, ttlSeconds: number = 300): string {
  const safeKey = path.basename(fileKey);
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(`${safeKey}:${exp}`)
    .digest("hex");
  return `/api/files/${encodeURIComponent(safeKey)}?exp=${exp}&sig=${sig}`;
}

export function verifySignedFileToken(fileKey: string, expParam: string | null, sigParam: string | null): boolean {
  if (!expParam || !sigParam) return false;
  const exp = Number(expParam);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;

  const safeKey = path.basename(fileKey);
  const expected = crypto
    .createHmac("sha256", getSigningSecret())
    .update(`${safeKey}:${exp}`)
    .digest("hex");

  const a = Buffer.from(sigParam);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function readStoredFile(fileKey: string): Promise<Buffer> {
  const safeKey = path.basename(fileKey);
  const fullPath = path.join(/*turbopackIgnore: true*/ getStorageDir(), safeKey);
  try {
    return await fs.readFile(fullPath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
      throw new AppError("NOT_FOUND", "Requested file was not found.");
    }
    throw err;
  }
}
