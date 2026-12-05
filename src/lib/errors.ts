import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(code: ErrorCode, message: string, statusCode?: number, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode ?? defaultStatusForCode(code);
    this.details = details;
  }
}

function defaultStatusForCode(code: ErrorCode): number {
  switch (code) {
    case "VALIDATION_ERROR":
      return 400;
    case "UNAUTHENTICATED":
      return 401;
    case "FORBIDDEN":
      return 403;
    case "NOT_FOUND":
      return 404;
    case "CONFLICT":
      return 409;
    case "RATE_LIMITED":
      return 429;
    case "INTERNAL_ERROR":
    default:
      return 500;
  }
}

export function apiSuccess<T>(data: T, status: number = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function apiErrorResponse(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      },
      { status: err.statusCode }
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR" satisfies ErrorCode,
          message: "Input validation failed",
          details: err.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "CONFLICT" satisfies ErrorCode,
            message: "A record with this unique value already exists.",
          },
        },
        { status: 409 }
      );
    }
    if (err.code === "P2025") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "NOT_FOUND" satisfies ErrorCode,
            message: "Requested record was not found.",
          },
        },
        { status: 404 }
      );
    }
  }

  console.error("[API_ERROR]", err);
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "INTERNAL_ERROR" satisfies ErrorCode,
        message: "An unexpected error occurred.",
      },
    },
    { status: 500 }
  );
}
