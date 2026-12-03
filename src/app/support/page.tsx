"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FieldLabel, Input, Select, Textarea } from "@/components/ui/FormControls";

export default function SupportPage() {
  const { data: session } = useSession();
  const [targetType, setTargetType] = useState("PROJECT");
  const [targetId, setTargetId] = useState("");
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType,
        targetId: targetId || "general-support",
        reason,
        details,
      }),
    });
    const json = await res.json();
    if (json.ok) {
      setStatusMsg("Your report/enquiry has been logged for our support team.");
      setReason("");
      setDetails("");
      setTargetId("");
    } else {
      setErrorMsg(json.error?.message || "Unable to submit report.");
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold text-[#172554]">Support & Safety Reporting</h1>
      <p className="mt-2 text-sm text-slate-600">
        Report suspicious projects, profiles, or messages, or log a support request.
      </p>

      <Card className="mt-6">
        {!session?.user ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-700">
              Please sign in to submit an authenticated support or moderation report.
            </p>
            <Link href="/login">
              <Button>Sign in</Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel>Target Type</FieldLabel>
                <Select
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value)}
                >
                  <option value="PROJECT">Project</option>
                  <option value="USER">User / Profile</option>
                  <option value="MESSAGE">Message</option>
                  <option value="PORTFOLIO">Portfolio</option>
                </Select>
              </div>
              <div>
                <FieldLabel>Target Reference ID</FieldLabel>
                <Input
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  placeholder="Optional ID or general-support"
                />
              </div>
            </div>
            <div>
              <FieldLabel required>Subject / Reason</FieldLabel>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                placeholder="Brief summary of the issue"
              />
            </div>
            <div>
              <FieldLabel required>Details</FieldLabel>
              <Textarea
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                required
                minLength={10}
                placeholder="Provide full details and context..."
              />
            </div>
            {errorMsg ? <p className="text-sm text-[#DC2626]">{errorMsg}</p> : null}
            {statusMsg ? <p className="text-sm text-[#16A34A]">{statusMsg}</p> : null}
            <Button type="submit">Submit to Support</Button>
          </form>
        )}
      </Card>
    </div>
  );
}
