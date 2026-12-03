import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOptionalActor, hasRole } from "@/modules/auth/policies";
import { formatMoney } from "@/lib/money";
import { FREELANCER_NAV } from "@/lib/nav-config";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { Card, EmptyState, StatusBadge } from "@/components/ui/Card";
import { WithdrawProposalButton } from "@/components/proposals/WithdrawProposalButton";

export const dynamic = "force-dynamic";

export default async function FreelancerProposalsPage() {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");
  if (!hasRole(actor, "FREELANCER")) redirect("/dashboard");

  const proposals = await prisma.proposal.findMany({
    where: { freelancerId: actor.id },
    orderBy: { createdAt: "desc" },
    include: {
      project: { select: { id: true, title: true, status: true } },
      contract: { select: { id: true } },
    },
  });

  return (
    <WorkspaceShell
      title="My Proposals"
      subtitle="Track submitted, shortlisted, accepted, and withdrawn proposals."
      navItems={FREELANCER_NAV}
    >
      {proposals.length === 0 ? (
        <EmptyState
          title="No proposals submitted yet"
          description="Explore open projects to submit your first proposal."
        />
      ) : (
        <div className="space-y-4">
          {proposals.map((p) => (
            <Card key={p.id}>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/projects/${p.project.id}`}
                      className="text-base font-semibold text-[#172554] hover:text-[#2563EB]"
                    >
                      {p.project.title}
                    </Link>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="mt-2 text-sm text-slate-600">{p.coverLetter}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    Proposed: {formatMoney(p.amountMinor, p.currency)} •{" "}
                    {p.estimatedDays} days
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {p.contract ? (
                    <Link
                      href={`/contracts/${p.contract.id}`}
                      className="text-sm font-medium text-[#2563EB] hover:underline"
                    >
                      Open Contract →
                    </Link>
                  ) : ["SUBMITTED", "VIEWED", "SHORTLISTED"].includes(p.status) ? (
                    <WithdrawProposalButton proposalId={p.id} />
                  ) : null}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
