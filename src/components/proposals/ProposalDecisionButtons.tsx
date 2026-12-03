"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

export function ProposalDecisionButtons({
  proposalId,
  status,
  projectStatus,
}: {
  proposalId: string;
  status: string;
  projectStatus: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const actionable =
    projectStatus === "PUBLISHED" &&
    ["SUBMITTED", "VIEWED", "SHORTLISTED"].includes(status);

  if (!actionable) return null;

  async function updateStatus(action: "SHORTLIST" | "REJECT") {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/proposals/${proposalId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    setLoading(false);
    if (!json.ok) {
      setError(json.error?.message || "Update failed");
    } else {
      router.refresh();
    }
  }

  async function acceptProposal() {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/proposals/${proposalId}/accept`, {
      method: "POST",
    });
    const json = await res.json();
    setLoading(false);
    if (!json.ok) {
      setError(json.error?.message || "Could not accept proposal");
    } else {
      router.push(`/contracts/${json.data.id}`);
      router.refresh();
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={acceptProposal} disabled={loading}>
          Accept & Hire
        </Button>
        {status !== "SHORTLISTED" && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => updateStatus("SHORTLIST")}
            disabled={loading}
          >
            Shortlist
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => updateStatus("REJECT")}
          disabled={loading}
        >
          Reject
        </Button>
      </div>
      {error ? <p className="text-xs text-[#DC2626]">{error}</p> : null}
    </div>
  );
}
