"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download, Paperclip } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { Button } from "@/components/ui/Button";
import { Card, StatusBadge } from "@/components/ui/Card";
import { FieldLabel, Input, Textarea } from "@/components/ui/FormControls";

interface DeliverableAttachment {
  fileKey: string;
  fileName: string;
  downloadUrl: string;
}

interface MilestoneView {
  id: string;
  title: string;
  description: string | null;
  orderIndex: number;
  amountMinor: number;
  currency: string;
  status: string;
  deliverables: Array<{
    id: string;
    version: number;
    notes: string;
    createdAt: string;
    attachments: DeliverableAttachment[];
  }>;
  payments: Array<{
    id: string;
    status: string;
    amountMinor: number;
    providerRef: string;
  }>;
}

export function ContractWorkspaceClient({
  contractId,
  contractStatus,
  currency,
  isClient,
  isFreelancer,
  milestones,
  disputes,
  reviews,
  userAlreadyReviewed,
}: {
  contractId: string;
  contractStatus: string;
  currency: string;
  isClient: boolean;
  isFreelancer: boolean;
  milestones: MilestoneView[];
  disputes: Array<{
    id: string;
    reason: string;
    status: string;
    resolutionNotes: string | null;
    evidence: Array<{
      id: string;
      summary: string;
      fileName: string | null;
      downloadUrl: string | null;
    }>;
  }>;
  reviews: Array<{
    id: string;
    rating: number;
    comment: string;
    reviewerId: string;
  }>;
  userAlreadyReviewed: boolean;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [submitNotes, setSubmitNotes] = useState<Record<string, string>>({});
  const [submitFiles, setSubmitFiles] = useState<Record<string, File | null>>({});
  const [revisionFeedback, setRevisionFeedback] = useState<Record<string, string>>({});

  const [newTitle, setNewTitle] = useState("");
  const [newAmountMajor, setNewAmountMajor] = useState("");
  const [newDesc, setNewDesc] = useState("");

  const [disputeReason, setDisputeReason] = useState("");
  const [disputeDesc, setDisputeDesc] = useState("");
  const [disputeOpen, setDisputeOpen] = useState(false);

  const [rating, setRating] = useState("5");
  const [reviewComment, setReviewComment] = useState("");

  async function fundMilestone(milestoneId: string) {
    setBusyId(milestoneId);
    setError(null);
    const res = await fetch("/api/payments/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ milestoneId }),
    });
    const json = await res.json();
    setBusyId(null);
    if (!json.ok) {
      setError(json.error?.message || "Failed to start checkout.");
      return;
    }
    router.push(json.data.checkoutUrl);
  }

  async function startWork(milestoneId: string) {
    setBusyId(milestoneId);
    setError(null);
    const res = await fetch(`/api/milestones/${milestoneId}/start`, { method: "POST" });
    const json = await res.json();
    setBusyId(null);
    if (!json.ok) setError(json.error?.message || "Could not start milestone.");
    else router.refresh();
  }

  async function submitDeliverable(milestoneId: string) {
    setBusyId(milestoneId);
    setError(null);
    try {
      const attachmentKeys: string[] = [];
      const selectedFile = submitFiles[milestoneId];
      if (selectedFile) {
        const fd = new FormData();
        fd.append("file", selectedFile);
        fd.append("scope", "deliverable");
        const upRes = await fetch("/api/uploads", { method: "POST", body: fd });
        const upJson = await upRes.json();
        if (!upJson.ok) {
          setError(upJson.error?.message || "Deliverable upload failed.");
          setBusyId(null);
          return;
        }
        attachmentKeys.push(upJson.data.fileKey);
      }

      const res = await fetch(`/api/milestones/${milestoneId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notes: submitNotes[milestoneId] || "",
          ...(attachmentKeys.length > 0 ? { attachmentKeys } : {}),
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message || "Submission failed.");
      } else {
        setSubmitFiles((prev) => ({ ...prev, [milestoneId]: null }));
        setSubmitNotes((prev) => ({ ...prev, [milestoneId]: "" }));
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function reviewMilestone(
    milestoneId: string,
    decision: "APPROVE" | "REQUEST_REVISION"
  ) {
    setBusyId(milestoneId);
    setError(null);
    const res = await fetch(`/api/milestones/${milestoneId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        feedback: revisionFeedback[milestoneId] || undefined,
      }),
    });
    const json = await res.json();
    setBusyId(null);
    if (!json.ok) setError(json.error?.message || "Review update failed.");
    else router.refresh();
  }

  async function releasePayment(paymentId: string) {
    setBusyId(paymentId);
    setError(null);
    const res = await fetch(`/api/payments/${paymentId}/release`, { method: "POST" });
    const json = await res.json();
    setBusyId(null);
    if (!json.ok) setError(json.error?.message || "Could not release payment.");
    else router.refresh();
  }

  async function addMilestone(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch(`/api/contracts/${contractId}/milestones`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle,
        description: newDesc,
        amountMinor: Math.round(Number(newAmountMajor) * 100),
      }),
    });
    const json = await res.json();
    if (!json.ok) setError(json.error?.message || "Failed to add milestone.");
    else {
      setNewTitle("");
      setNewAmountMajor("");
      setNewDesc("");
      router.refresh();
    }
  }

  async function handleOpenDispute(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/disputes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contractId,
        reason: disputeReason,
        description: disputeDesc,
      }),
    });
    const json = await res.json();
    if (!json.ok) setError(json.error?.message || "Could not open dispute.");
    else {
      setDisputeOpen(false);
      router.refresh();
    }
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contractId,
        rating: Number(rating),
        comment: reviewComment,
      }),
    });
    const json = await res.json();
    if (!json.ok) setError(json.error?.message || "Review submission failed.");
    else router.refresh();
  }

  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-[#DC2626]">
          {error}
        </div>
      ) : null}

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-[#172554]">Milestones</h2>
        {milestones.map((m) => {
          const verifiedPayment = m.payments.find((p) =>
            ["FUNDS_RECORDED", "ELIGIBLE_FOR_RELEASE", "TRANSFERRED"].includes(
              p.status
            )
          );
          const releasablePayment = m.payments.find(
            (p) =>
              p.status === "ELIGIBLE_FOR_RELEASE" ||
              (m.status === "APPROVED" && p.status === "FUNDS_RECORDED")
          );

          return (
            <Card key={m.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500">
                      #{m.orderIndex}
                    </span>
                    <h3 className="text-base font-bold text-[#172554]">{m.title}</h3>
                    <StatusBadge status={m.status} />
                  </div>
                  {m.description ? (
                    <p className="mt-1 text-sm text-slate-600">{m.description}</p>
                  ) : null}
                </div>
                <div className="text-right">
                  <p className="font-bold text-[#172554]">
                    {formatMoney(m.amountMinor, m.currency)}
                  </p>
                  {verifiedPayment ? (
                    <p className="text-xs text-[#16A34A]">
                      Payment: {verifiedPayment.status.replace(/_/g, " ")}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500">Not funded yet</p>
                  )}
                </div>
              </div>

              {m.deliverables.length > 0 && (
                <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Deliverable Submissions
                  </p>
                  {m.deliverables.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"
                    >
                      <span className="font-semibold text-[#172554]">
                        Version {d.version}:
                      </span>{" "}
                      <span className="text-slate-700">{d.notes}</span>
                      {d.attachments.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {d.attachments.map((att) => (
                            <a
                              key={att.fileKey}
                              href={att.downloadUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-xs font-medium text-[#2563EB] hover:bg-blue-50"
                            >
                              <Paperclip className="h-3 w-3" />
                              <span>{att.fileName}</span>
                              <Download className="h-3 w-3" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                {isClient &&
                  contractStatus === "ACTIVE" &&
                  !verifiedPayment &&
                  ["PENDING", "IN_PROGRESS", "SUBMITTED"].includes(m.status) && (
                    <Button
                      size="sm"
                      onClick={() => fundMilestone(m.id)}
                      disabled={busyId === m.id}
                    >
                      Fund Milestone (Simulated)
                    </Button>
                  )}

                {isFreelancer &&
                  contractStatus === "ACTIVE" &&
                  ["PENDING", "FUNDED", "REVISION_REQUESTED"].includes(m.status) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => startWork(m.id)}
                      disabled={busyId === m.id}
                    >
                      Mark In Progress
                    </Button>
                  )}

                {isClient &&
                  m.status === "APPROVED" &&
                  releasablePayment && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => releasePayment(releasablePayment.id)}
                      disabled={busyId === releasablePayment.id}
                    >
                      Release Funds to Freelancer
                    </Button>
                  )}
              </div>

              {isFreelancer &&
                contractStatus === "ACTIVE" &&
                ["PENDING", "FUNDED", "IN_PROGRESS", "REVISION_REQUESTED"].includes(
                  m.status
                ) && (
                  <div className="mt-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <FieldLabel>Submit Deliverable Notes</FieldLabel>
                    <Textarea
                      rows={2}
                      value={submitNotes[m.id] ?? ""}
                      onChange={(e) =>
                        setSubmitNotes((prev) => ({
                          ...prev,
                          [m.id]: e.target.value,
                        }))
                      }
                      placeholder="Summarize completed work, links, and verification notes..."
                    />
                    <div>
                      <FieldLabel>Optional Deliverable File (PNG/JPG/PDF/ZIP/TXT, max 10MB)</FieldLabel>
                      <input
                        type="file"
                        onChange={(e) =>
                          setSubmitFiles((prev) => ({
                            ...prev,
                            [m.id]: e.target.files?.[0] ?? null,
                          }))
                        }
                        className="text-xs text-slate-600"
                      />
                    </div>
                    <Button
                      size="sm"
                      onClick={() => submitDeliverable(m.id)}
                      disabled={busyId === m.id}
                    >
                      Submit Deliverable
                    </Button>
                  </div>
                )}

              {isClient && contractStatus === "ACTIVE" && m.status === "SUBMITTED" && (
                <div className="mt-4 space-y-2 rounded-lg border border-blue-200 bg-blue-50/40 p-3">
                  <FieldLabel>Client Review / Revision Notes</FieldLabel>
                  <Input
                    value={revisionFeedback[m.id] ?? ""}
                    onChange={(e) =>
                      setRevisionFeedback((prev) => ({
                        ...prev,
                        [m.id]: e.target.value,
                      }))
                    }
                    placeholder="Optional approval note or revision instructions..."
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => reviewMilestone(m.id, "APPROVE")}
                      disabled={busyId === m.id}
                    >
                      Approve Deliverable
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => reviewMilestone(m.id, "REQUEST_REVISION")}
                      disabled={busyId === m.id}
                    >
                      Request Revision
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {isClient && contractStatus === "ACTIVE" && (
        <Card>
          <h3 className="text-base font-bold text-[#172554]">Add New Milestone</h3>
          <form onSubmit={addMilestone} className="mt-3 grid gap-3 sm:grid-cols-3">
            <Input
              required
              placeholder="Milestone title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
            <Input
              required
              type="number"
              min={1}
              placeholder={`Amount (${currency})`}
              value={newAmountMajor}
              onChange={(e) => setNewAmountMajor(e.target.value)}
            />
            <Input
              placeholder="Description (optional)"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
            />
            <Button type="submit" size="sm" variant="outline" className="sm:w-fit">
              Add Milestone
            </Button>
          </form>
        </Card>
      )}

      {contractStatus === "COMPLETED" && (
        <Card>
          <h3 className="text-base font-bold text-[#172554]">Contract Reviews</h3>
          {reviews.length > 0 && (
            <div className="mt-3 space-y-2">
              {reviews.map((r) => (
                <div
                  key={r.id}
                  className="rounded-lg border border-slate-200 p-3 text-sm"
                >
                  <span className="font-semibold text-[#D97706]">★ {r.rating}/5</span>
                  <p className="mt-1 text-slate-700">{r.comment}</p>
                </div>
              ))}
            </div>
          )}
          {!userAlreadyReviewed && (isClient || isFreelancer) && (
            <form onSubmit={handleSubmitReview} className="mt-4 space-y-3">
              <div className="max-w-xs">
                <FieldLabel required>Rating (1–5)</FieldLabel>
                <Input
                  type="number"
                  min={1}
                  max={5}
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel required>Review Comment</FieldLabel>
                <Textarea
                  rows={3}
                  minLength={5}
                  required
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share feedback on communication, quality, and delivery..."
                />
              </div>
              <Button type="submit" size="sm">
                Submit Review
              </Button>
            </form>
          )}
        </Card>
      )}

      <Card>
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#172554]">Disputes & Escalation</h3>
          {(isClient || isFreelancer) && contractStatus !== "CANCELLED" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDisputeOpen((v) => !v)}
            >
              Open Dispute
            </Button>
          )}
        </div>

        {disputeOpen && (
          <form onSubmit={handleOpenDispute} className="mt-4 space-y-3 border-t border-slate-100 pt-3">
            <div>
              <FieldLabel required>Reason</FieldLabel>
              <Input
                required
                minLength={5}
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="e.g. Missed deliverable acceptance criteria"
              />
            </div>
            <div>
              <FieldLabel required>Description & Evidence Summary</FieldLabel>
              <Textarea
                rows={3}
                required
                minLength={20}
                value={disputeDesc}
                onChange={(e) => setDisputeDesc(e.target.value)}
              />
            </div>
            <Button type="submit" size="sm" variant="danger">
              Submit Dispute Case
            </Button>
          </form>
        )}

        {disputes.length > 0 && (
          <div className="mt-3 space-y-2">
            {disputes.map((d) => (
              <div
                key={d.id}
                className="rounded-lg border border-red-200 bg-red-50/30 p-3 text-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#172554]">{d.reason}</span>
                  <StatusBadge status={d.status} />
                </div>
                {d.resolutionNotes ? (
                  <p className="mt-1 text-xs text-slate-600">
                    Resolution: {d.resolutionNotes}
                  </p>
                ) : null}
                {d.evidence.length > 0 && (
                  <div className="mt-2 space-y-1.5 border-t border-red-200/70 pt-2">
                    {d.evidence.map((ev) => (
                      <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                        <span>{ev.summary}</span>
                        {ev.downloadUrl ? (
                          <a
                            href={ev.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2 py-0.5 font-medium text-[#2563EB] hover:bg-blue-50"
                          >
                            <Paperclip className="h-3 w-3" />
                            <span>{ev.fileName || "Download evidence"}</span>
                            <Download className="h-3 w-3" />
                          </a>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
