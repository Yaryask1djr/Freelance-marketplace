"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download, Paperclip } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { formatUtcDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge, Card, StatusBadge } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/FormControls";

export function AdminConsoleClient({
  isAdmin,
  users,
  disputes,
  reports,
  payments,
  auditLogs,
  categories,
}: {
  isAdmin: boolean;
  users: Array<{
    id: string;
    name: string | null;
    email: string;
    status: string;
    roles: string[];
  }>;
  disputes: Array<{
    id: string;
    contractId: string;
    reason: string;
    description: string;
    status: string;
    contractTitle: string;
    evidence: Array<{
      id: string;
      summary: string;
      fileName: string | null;
      downloadUrl: string | null;
    }>;
  }>;
  reports: Array<{
    id: string;
    targetType: string;
    targetId: string;
    reason: string;
    details: string;
    status: string;
  }>;
  payments: Array<{
    id: string;
    providerRef: string;
    amountMinor: number;
    platformFeeMinor: number;
    currency: string;
    status: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string;
    actorEmail: string | null;
    createdAt: string;
  }>;
  categories: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [newCatName, setNewCatName] = useState("");
  const [newSkillName, setNewSkillName] = useState("");
  const [skillCategoryId, setSkillCategoryId] = useState(categories[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);

  async function toggleUserSuspension(userId: string, currentStatus: string) {
    setError(null);
    const nextStatus = currentStatus === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = await res.json();
    if (!json.ok) setError(json.error?.message || "Failed to update user.");
    else router.refresh();
  }

  async function resolveDispute(
    disputeId: string,
    status: "RESOLVED_FREELANCER" | "RESOLVED_CLIENT"
  ) {
    setError(null);
    const res = await fetch(`/api/disputes/${disputeId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        resolutionNotes: `Resolved by staff (${status}).`,
        assignToSelf: true,
      }),
    });
    const json = await res.json();
    if (!json.ok) setError(json.error?.message || "Failed to resolve dispute.");
    else router.refresh();
  }

  async function handleReport(
    reportId: string,
    status: "ACTIONED" | "DISMISSED"
  ) {
    setError(null);
    const res = await fetch(`/api/reports/${reportId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        resolutionNotes: `Reviewed by staff (${status}).`,
      }),
    });
    const json = await res.json();
    if (!json.ok) setError(json.error?.message || "Failed to update report.");
    else router.refresh();
  }

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/admin/taxonomy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "CATEGORY", name: newCatName }),
    });
    const json = await res.json();
    if (!json.ok) setError(json.error?.message || "Could not create category.");
    else {
      setNewCatName("");
      router.refresh();
    }
  }

  async function addSkill(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/admin/taxonomy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "SKILL",
        name: newSkillName,
        categoryId: skillCategoryId || undefined,
      }),
    });
    const json = await res.json();
    if (!json.ok) setError(json.error?.message || "Could not create skill.");
    else {
      setNewSkillName("");
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-[#DC2626]">
          {error}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-base font-bold text-[#172554]">Disputes Queue</h2>
          <div className="mt-3 space-y-3">
            {disputes.length === 0 ? (
              <p className="text-sm text-slate-600">No disputes on record.</p>
            ) : (
              disputes.map((d) => (
                <div
                  key={d.id}
                  className="rounded-lg border border-slate-200 p-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#172554]">
                      {d.contractTitle} — {d.reason}
                    </span>
                    <StatusBadge status={d.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{d.description}</p>
                  {d.evidence.length > 0 && (
                    <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
                      {d.evidence.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700"
                        >
                          <span>{ev.summary}</span>
                          {ev.downloadUrl ? (
                            <a
                              href={ev.downloadUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50/70 px-2 py-0.5 font-medium text-[#2563EB] hover:bg-blue-100"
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
                  {["OPEN", "UNDER_REVIEW"].includes(d.status) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        onClick={() => resolveDispute(d.id, "RESOLVED_FREELANCER")}
                      >
                        Resolve for Freelancer
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => resolveDispute(d.id, "RESOLVED_CLIENT")}
                      >
                        Resolve for Client
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <h2 className="text-base font-bold text-[#172554]">Moderation Reports</h2>
          <div className="mt-3 space-y-3">
            {reports.length === 0 ? (
              <p className="text-sm text-slate-600">No safety reports submitted.</p>
            ) : (
              reports.map((r) => (
                <div
                  key={r.id}
                  className="rounded-lg border border-slate-200 p-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#172554]">
                      [{r.targetType}] {r.reason}
                    </span>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{r.details}</p>
                  {["OPEN", "REVIEWING"].includes(r.status) && (
                    <div className="mt-3 flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => handleReport(r.id, "ACTIONED")}
                      >
                        Mark Actioned
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleReport(r.id, "DISMISSED")}
                      >
                        Dismiss
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {isAdmin && (
        <>
          <Card>
            <h2 className="text-base font-bold text-[#172554]">
              Categories & Skills Taxonomy
            </h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <form onSubmit={addCategory} className="flex gap-2">
                <Input
                  required
                  placeholder="New category name"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
                <Button type="submit" size="sm">
                  Add Category
                </Button>
              </form>
              <form onSubmit={addSkill} className="flex gap-2">
                <Input
                  required
                  placeholder="New skill name"
                  value={newSkillName}
                  onChange={(e) => setNewSkillName(e.target.value)}
                />
                <Select
                  value={skillCategoryId}
                  onChange={(e) => setSkillCategoryId(e.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Button type="submit" size="sm">
                  Add Skill
                </Button>
              </form>
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-bold text-[#172554]">User Governance</h2>
            <div className="mt-3 space-y-2">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm"
                >
                  <div>
                    <span className="font-semibold text-[#172554]">
                      {u.name || u.email}
                    </span>
                    <span className="ml-2 text-xs text-slate-500">{u.email}</span>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {u.roles.map((r) => (
                        <Badge key={r} tone="navy">
                          {r}
                        </Badge>
                      ))}
                      <StatusBadge status={u.status} />
                    </div>
                  </div>
                  {!u.roles.includes("ADMIN") && (
                    <Button
                      size="sm"
                      variant={u.status === "SUSPENDED" ? "outline" : "danger"}
                      onClick={() => toggleUserSuspension(u.id, u.status)}
                    >
                      {u.status === "SUSPENDED" ? "Reactivate" : "Suspend"}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-bold text-[#172554]">
              Transactions Monitor
            </h2>
            <div className="mt-3 space-y-2">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs"
                >
                  <span>
                    <strong>{p.providerRef}</strong> • Gross:{" "}
                    {formatMoney(p.amountMinor, p.currency)} • Fee:{" "}
                    {formatMoney(p.platformFeeMinor, p.currency)}
                  </span>
                  <StatusBadge status={p.status} />
                </div>
              ))}
            </div>
          </Card>
        </>
      )}

      <Card>
        <h2 className="text-base font-bold text-[#172554]">Recent Audit Logs</h2>
        <div className="mt-3 space-y-1.5 text-xs">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-1.5"
            >
              <span>
                <strong className="text-[#172554]">{log.action}</strong> •{" "}
                {log.targetType} ({log.targetId}) • Actor:{" "}
                {log.actorEmail || "System"}
              </span>
              <span className="text-slate-400">
                {formatUtcDateTime(log.createdAt)}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
