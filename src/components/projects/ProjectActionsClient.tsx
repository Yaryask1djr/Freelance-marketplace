"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Flag, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FieldLabel, Input, Textarea } from "@/components/ui/FormControls";

export function ProjectActionsClient({
  projectId,
  currency,
  isAuthenticated,
  isFreelancer,
  isOwner,
  isPublished,
  initialSaved,
  existingProposalStatus,
}: {
  projectId: string;
  currency: string;
  isAuthenticated: boolean;
  isFreelancer: boolean;
  isOwner: boolean;
  isPublished: boolean;
  initialSaved: boolean;
  existingProposalStatus: string | null;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initialSaved);
  const [coverLetter, setCoverLetter] = useState("");
  const [amountMajor, setAmountMajor] = useState("");
  const [estimatedDays, setEstimatedDays] = useState("14");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportDetails, setReportDetails] = useState("");

  async function handleSaveToggle() {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    const res = await fetch(`/api/projects/${projectId}/save`, { method: "POST" });
    const json = await res.json();
    if (json.ok) {
      setSaved(json.data.saved);
      router.refresh();
    }
  }

  async function handleProposalSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const amountMinor = Math.round(Number(amountMajor) * 100);
      const res = await fetch(`/api/projects/${projectId}/proposals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          coverLetter,
          amountMinor,
          currency,
          estimatedDays: Number(estimatedDays),
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message || "Failed to submit proposal.");
      } else {
        setSuccess("Proposal submitted successfully!");
        router.refresh();
      }
    } catch {
      setError("Network error while submitting proposal.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReportSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: "PROJECT",
        targetId: projectId,
        reason: reportReason,
        details: reportDetails,
      }),
    });
    const json = await res.json();
    if (json.ok) {
      setReportOpen(false);
      setReportReason("");
      setReportDetails("");
      setSuccess("Report submitted to Trust & Safety.");
    } else {
      setError(json.error?.message || "Could not submit report.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {isAuthenticated && !isOwner && (
          <Button variant="outline" size="sm" onClick={handleSaveToggle}>
            <Bookmark className="h-4 w-4" />
            {saved ? "Saved" : "Save Project"}
          </Button>
        )}
        {isAuthenticated && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setReportOpen((v) => !v)}
          >
            <Flag className="h-4 w-4" />
            Report Project
          </Button>
        )}
      </div>

      {reportOpen && (
        <Card className="border-amber-200 bg-amber-50/40">
          <h3 className="text-sm font-semibold text-[#172554]">Report Suspicious Project</h3>
          <form onSubmit={handleReportSubmit} className="mt-3 space-y-3">
            <div>
              <FieldLabel required>Reason</FieldLabel>
              <Input
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="e.g. Off-platform payment solicitation"
                required
              />
            </div>
            <div>
              <FieldLabel required>Details</FieldLabel>
              <Textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Describe what appears suspicious..."
                required
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm" variant="danger">
                Submit Report
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setReportOpen(false)}
              >
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      {isOwner ? (
        <Card className="border-blue-200 bg-blue-50/40">
          <p className="text-sm font-medium text-[#172554]">
            You own this project. Manage incoming bids from your Client Workspace.
          </p>
          <Button
            className="mt-3"
            size="sm"
            onClick={() => router.push(`/client/projects/${projectId}/proposals`)}
          >
            Review Proposals
          </Button>
        </Card>
      ) : existingProposalStatus ? (
        <Card className="border-emerald-200 bg-emerald-50/40">
          <p className="text-sm font-medium text-emerald-900">
            You already submitted a proposal (Status:{" "}
            <strong>{existingProposalStatus}</strong>).
          </p>
        </Card>
      ) : !isPublished ? (
        <Card>
          <p className="text-sm text-slate-600">
            This project is not currently accepting new proposals.
          </p>
        </Card>
      ) : !isAuthenticated ? (
        <Card>
          <p className="text-sm text-slate-700">
            Sign in with a freelancer account to submit a proposal for this project.
          </p>
          <Button className="mt-3" size="sm" onClick={() => router.push("/login")}>
            Sign in to Apply
          </Button>
        </Card>
      ) : !isFreelancer ? (
        <Card>
          <p className="text-sm text-slate-600">
            Only accounts with a Freelancer role can submit proposals.
          </p>
        </Card>
      ) : (
        <Card>
          <h2 className="text-lg font-bold text-[#172554]">Submit a Proposal</h2>
          <p className="mt-1 text-sm text-slate-600">
            Propose clear terms, total price ({currency}), and estimated timeline.
          </p>
          <form onSubmit={handleProposalSubmit} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="amountMajor" required>
                  Bid Amount ({currency})
                </FieldLabel>
                <Input
                  id="amountMajor"
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={amountMajor}
                  onChange={(e) => setAmountMajor(e.target.value)}
                  placeholder="e.g. 150000"
                />
              </div>
              <div>
                <FieldLabel htmlFor="estimatedDays" required>
                  Estimated Delivery (Days)
                </FieldLabel>
                <Input
                  id="estimatedDays"
                  type="number"
                  min={1}
                  max={365}
                  required
                  value={estimatedDays}
                  onChange={(e) => setEstimatedDays(e.target.value)}
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="coverLetter" required>
                Cover Letter & Execution Plan
              </FieldLabel>
              <Textarea
                id="coverLetter"
                rows={5}
                required
                minLength={20}
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
                placeholder="Explain your relevant experience, delivery approach, and milestones..."
              />
            </div>

            {error ? <p className="text-sm text-[#DC2626]">{error}</p> : null}
            {success ? <p className="text-sm text-[#16A34A]">{success}</p> : null}

            <Button type="submit" disabled={submitting}>
              <Send className="h-4 w-4" />
              {submitting ? "Submitting..." : "Submit Proposal"}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
