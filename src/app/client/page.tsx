import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOptionalActor, hasRole } from "@/modules/auth/policies";
import { formatBudgetRange, formatMoney } from "@/lib/money";
import { CLIENT_NAV } from "@/lib/nav-config";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { Card, EmptyState, StatusBadge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ProjectStatusActions } from "@/components/projects/ProjectStatusActions";

export const dynamic = "force-dynamic";

export default async function ClientOverviewPage() {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");
  if (!hasRole(actor, "CLIENT")) redirect("/dashboard");

  const [projects, contracts] = await Promise.all([
    prisma.project.findMany({
      where: { clientId: actor.id },
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { proposals: true } },
      },
    }),
    prisma.contract.findMany({
      where: { clientId: actor.id },
      orderBy: { updatedAt: "desc" },
      include: {
        freelancer: { select: { name: true } },
        milestones: { orderBy: { orderIndex: "asc" } },
      },
    }),
  ]);

  const milestonesAwaitingApproval = contracts.flatMap((c) =>
    c.milestones
      .filter((m) => m.status === "SUBMITTED")
      .map((m) => ({ ...m, contractTitle: c.title }))
  );

  return (
    <WorkspaceShell
      title="Client Workspace"
      subtitle="Post project briefs, review proposals, approve deliverables, and track payments."
      navItems={CLIENT_NAV}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-medium text-slate-500">Published Projects</p>
          <p className="mt-1 text-2xl font-bold text-[#172554]">
            {projects.filter((p) => p.status === "PUBLISHED").length}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Total Proposals Received</p>
          <p className="mt-1 text-2xl font-bold text-[#2563EB]">
            {projects.reduce((sum, p) => sum + p._count.proposals, 0)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Active Contracts</p>
          <p className="mt-1 text-2xl font-bold text-[#172554]">
            {contracts.filter((c) => c.status === "ACTIVE").length}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Milestones Awaiting Review</p>
          <p className="mt-1 text-2xl font-bold text-[#D97706]">
            {milestonesAwaitingApproval.length}
          </p>
        </Card>
      </div>

      {milestonesAwaitingApproval.length > 0 && (
        <Card className="mt-6 border-amber-200 bg-amber-50/40">
          <h2 className="text-base font-bold text-[#172554]">
            Milestones Requiring Your Review
          </h2>
          <div className="mt-3 space-y-2">
            {milestonesAwaitingApproval.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-lg border border-amber-200 bg-white p-3 text-sm"
              >
                <div>
                  <span className="font-semibold text-[#172554]">{m.title}</span>
                  <span className="ml-2 text-xs text-slate-500">
                    ({m.contractTitle}) • {formatMoney(m.amountMinor, m.currency)}
                  </span>
                </div>
                <Link href={`/contracts/${m.contractId}`}>
                  <Button size="sm">Review Deliverable</Button>
                </Link>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#172554]">My Projects</h2>
          <Link href="/client/projects/new">
            <Button size="sm">Post New Project</Button>
          </Link>
        </div>

        <div className="mt-4 space-y-3">
          {projects.length === 0 ? (
            <EmptyState
              title="No projects posted yet"
              description="Create your first project brief to start receiving proposals."
              action={
                <Link href="/client/projects/new">
                  <Button size="sm">Create Project</Button>
                </Link>
              }
            />
          ) : (
            projects.map((p) => (
              <div
                key={p.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/projects/${p.id}`}
                      className="font-semibold text-[#172554] hover:text-[#2563EB]"
                    >
                      {p.title}
                    </Link>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatBudgetRange(p.budgetMin, p.budgetMax, p.currency, p.budgetType)}{" "}
                    • {p._count.proposals} proposals
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/client/projects/${p.id}/proposals`}>
                    <Button size="sm" variant="outline">
                      Proposals ({p._count.proposals})
                    </Button>
                  </Link>
                  <ProjectStatusActions projectId={p.id} status={p.status} />
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </WorkspaceShell>
  );
}
