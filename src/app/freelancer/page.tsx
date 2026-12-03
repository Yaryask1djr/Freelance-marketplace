import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOptionalActor, hasRole } from "@/modules/auth/policies";
import { getUserFinancialSummary } from "@/modules/payments/payment.service";
import { formatMoney } from "@/lib/money";
import { FREELANCER_NAV } from "@/lib/nav-config";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { Card, EmptyState, StatusBadge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function FreelancerOverviewPage() {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");
  if (!hasRole(actor, "FREELANCER")) redirect("/dashboard");

  const [contracts, proposals, financial] = await Promise.all([
    prisma.contract.findMany({
      where: { freelancerId: actor.id },
      orderBy: { updatedAt: "desc" },
      include: {
        client: { select: { name: true } },
        milestones: { orderBy: { orderIndex: "asc" } },
      },
    }),
    prisma.proposal.findMany({
      where: { freelancerId: actor.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { project: { select: { id: true, title: true } } },
    }),
    getUserFinancialSummary(actor.id),
  ]);

  const activeContracts = contracts.filter((c) => c.status === "ACTIVE");

  return (
    <WorkspaceShell
      title="Freelancer Workspace"
      subtitle="Track active contracts, proposals, deliverables, and separated earnings."
      navItems={FREELANCER_NAV}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-medium text-slate-500">Active Contracts</p>
          <p className="mt-1 text-2xl font-bold text-[#172554]">
            {activeContracts.length}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Submitted Proposals</p>
          <p className="mt-1 text-2xl font-bold text-[#172554]">
            {proposals.filter((p) => p.status === "SUBMITTED").length}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Pending (In Milestone Hold)</p>
          <p className="mt-1 text-2xl font-bold text-[#D97706]">
            {formatMoney(financial.pendingBalanceMinor, "NGN")}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-slate-500">Available for Payout</p>
          <p className="mt-1 text-2xl font-bold text-[#16A34A]">
            {formatMoney(financial.availableBalanceMinor, "NGN")}
          </p>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#172554]">Active Contracts</h2>
            <Link href="/contracts" className="text-xs font-medium text-[#2563EB] hover:underline">
              View all
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {activeContracts.length === 0 ? (
              <EmptyState
                title="No active contracts"
                description="Browse published projects and submit a proposal to start working."
                action={
                  <Link href="/projects">
                    <Button size="sm">Find Projects</Button>
                  </Link>
                }
              />
            ) : (
              activeContracts.map((contract) => (
                <div
                  key={contract.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
                >
                  <div>
                    <Link
                      href={`/contracts/${contract.id}`}
                      className="font-semibold text-[#172554] hover:text-[#2563EB]"
                    >
                      {contract.title}
                    </Link>
                    <p className="text-xs text-slate-500">
                      Client: {contract.client.name} •{" "}
                      {formatMoney(contract.totalAmountMinor, contract.currency)}
                    </p>
                  </div>
                  <StatusBadge status={contract.status} />
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#172554]">Recent Proposals</h2>
            <Link
              href="/freelancer/proposals"
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              Manage
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {proposals.length === 0 ? (
              <p className="text-sm text-slate-600">You have not submitted any proposals yet.</p>
            ) : (
              proposals.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
                >
                  <div>
                    <Link
                      href={`/projects/${p.project.id}`}
                      className="text-sm font-semibold text-[#172554] hover:text-[#2563EB]"
                    >
                      {p.project.title}
                    </Link>
                    <p className="text-xs text-slate-500">
                      Bid: {formatMoney(p.amountMinor, p.currency)} • {p.estimatedDays} days
                    </p>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </WorkspaceShell>
  );
}
