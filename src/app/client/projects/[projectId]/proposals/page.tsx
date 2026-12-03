import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOptionalActor } from "@/modules/auth/policies";
import { listProjectProposals } from "@/modules/proposals/proposal.service";
import { formatMoney } from "@/lib/money";
import { CLIENT_NAV } from "@/lib/nav-config";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { Badge, Card, EmptyState, StatusBadge } from "@/components/ui/Card";
import { ProposalDecisionButtons } from "@/components/proposals/ProposalDecisionButtons";

export const dynamic = "force-dynamic";

export default async function ClientProjectProposalsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");
  const { projectId } = await params;

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { contract: { select: { id: true } } },
  });
  if (!project) notFound();

  let proposals;
  try {
    proposals = await listProjectProposals(actor, projectId);
  } catch {
    redirect("/client");
  }

  return (
    <WorkspaceShell
      title={`Proposals for "${project.title}"`}
      subtitle={`Project Status: ${project.status}`}
      navItems={CLIENT_NAV}
    >
      <div className="mb-4 flex items-center justify-between">
        <Link href="/client" className="text-sm text-[#2563EB] hover:underline">
          ← Back to Client Workspace
        </Link>
        {project.contract ? (
          <Link
            href={`/contracts/${project.contract.id}`}
            className="text-sm font-semibold text-[#16A34A] hover:underline"
          >
            Open Active Contract →
          </Link>
        ) : null}
      </div>

      {proposals.length === 0 ? (
        <EmptyState
          title="No proposals yet"
          description="Freelancers have not submitted proposals for this project yet."
        />
      ) : (
        <div className="space-y-4">
          {proposals.map((p) => (
            <Card key={p.id}>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/freelancers/${p.freelancer.id}`}
                      className="text-base font-bold text-[#172554] hover:text-[#2563EB]"
                    >
                      {p.freelancer.name}
                    </Link>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="text-xs font-medium text-slate-600">
                    {p.freelancer.freelancerProfile?.headline}
                  </p>
                  <p className="whitespace-pre-line text-sm text-slate-700">
                    {p.coverLetter}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {p.freelancer.freelancerProfile?.skills.map((fs) => (
                      <Badge key={fs.id} tone="blue">
                        {fs.skill.name}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-start gap-3 sm:items-end">
                  <div className="text-left sm:text-right">
                    <p className="text-lg font-bold text-[#172554]">
                      {formatMoney(p.amountMinor, p.currency)}
                    </p>
                    <p className="text-xs text-slate-500">
                      Estimated {p.estimatedDays} days
                    </p>
                  </div>
                  <ProposalDecisionButtons
                    proposalId={p.id}
                    status={p.status}
                    projectStatus={project.status}
                  />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
