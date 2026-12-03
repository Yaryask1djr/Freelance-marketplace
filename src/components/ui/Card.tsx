import React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 bg-white p-5 shadow-2xs",
        className
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: "neutral" | "blue" | "success" | "warning" | "danger" | "navy";
  className?: string;
}) {
  const tones = {
    neutral: "bg-slate-100 text-slate-700 border-slate-200",
    blue: "bg-blue-50 text-[#2563EB] border-blue-200",
    success: "bg-emerald-50 text-[#16A34A] border-emerald-200",
    warning: "bg-amber-50 text-[#D97706] border-amber-200",
    danger: "bg-red-50 text-[#DC2626] border-red-200",
    navy: "bg-[#172554]/10 text-[#172554] border-[#172554]/20",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = status.toUpperCase();
  let tone: "neutral" | "blue" | "success" | "warning" | "danger" | "navy" = "neutral";

  if (
    [
      "PUBLISHED",
      "ACTIVE",
      "ACCEPTED",
      "APPROVED",
      "RELEASED",
      "TRANSFERRED",
      "COMPLETED",
      "FUNDS_RECORDED",
      "FUNDED",
      "PAID",
      "RESOLVED_FREELANCER",
      "AVAILABLE",
    ].includes(s)
  ) {
    tone = "success";
  } else if (
    [
      "SUBMITTED",
      "PENDING",
      "PENDING_PROVIDER_CONFIRMATION",
      "UNDER_REVIEW",
      "IN_PROGRESS",
      "REVISION_REQUESTED",
      "SHORTLISTED",
      "ELIGIBLE_FOR_RELEASE",
      "LIMITED",
    ].includes(s)
  ) {
    tone = "warning";
  } else if (
    [
      "DISPUTED",
      "REJECTED",
      "FAILED",
      "SUSPENDED",
      "OPEN",
      "CANCELLED",
      "CLOSED",
      "REFUNDED",
    ].includes(s)
  ) {
    tone = "danger";
  } else if (["DRAFT", "PAUSED", "WITHDRAWN"].includes(s)) {
    tone = "neutral";
  }

  return <Badge tone={tone}>{status.replace(/_/g, " ")}</Badge>;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
      <h3 className="text-base font-semibold text-[#172554]">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
