import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Lock, Paperclip } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { createSignedFileUrl } from "@/lib/storage";
import { getOptionalActor, hasRole } from "@/modules/auth/policies";
import { getProjectDetail } from "@/modules/projects/project.service";
import { formatBudgetRange } from "@/lib/money";
import { formatUtcDate, safeJsonParse } from "@/lib/utils";
import { Badge, Card, StatusBadge } from "@/components/ui/Card";
import { ProjectActionsClient } from "@/components/projects/ProjectActionsClient";

export const dynamic = "force-dynamic";

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const actor = await getOptionalActor();

  let project;
  try {
    project = await getProjectDetail(projectId, actor);
  } catch {
    notFound();
  }

  const [savedRecord, existingProposal] = actor
    ? await Promise.all([
        prisma.savedProject.findUnique({
          where: { userId_projectId: { userId: actor.id, projectId } },
        }),
        prisma.proposal.findUnique({
          where: {
            projectId_freelancerId: { projectId, freelancerId: actor.id },
          },
          select: { status: true },
        }),
      ])
    : [null, null];

  const isOwner = actor?.id === project.clientId;
  const isFreelancer = actor ? hasRole(actor, "FREELANCER") : false;
  const projectAttachments = safeJsonParse<
    Array<{ fileKey: string; fileName: string }>
  >(project.attachmentsJson, []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-4">
        <Link href="/projects" className="text-sm text-[#2563EB] hover:underline">
          ← Back to Project Directory
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={project.status} />
              {project.category ? (
                <Badge tone="neutral">{project.category.name}</Badge>
              ) : null}
              <Badge tone="navy">{project.budgetType}</Badge>
            </div>
            <h1 className="mt-3 text-2xl font-bold text-[#172554]">{project.title}</h1>
            <p className="mt-1 text-xs text-slate-500">
              Posted {formatUtcDate(project.createdAt)} • {project._count.proposals}{" "}
              proposals submitted
            </p>

            <div className="mt-5 border-t border-slate-100 pt-4">
              <h2 className="text-sm font-semibold text-[#172554]">Scope & Details</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {project.description}
              </p>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {project.skills.map((ps) => (
                <Badge key={ps.id} tone="blue">
                  {ps.skill.name}
                </Badge>
              ))}
            </div>

            {projectAttachments.length > 0 ? (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Brief Attachments
                </h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  {actor ? (
                    projectAttachments.map((att) => (
                      <a
                        key={att.fileKey}
                        href={createSignedFileUrl(att.fileKey, 600)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-medium text-[#2563EB] hover:bg-blue-100"
                      >
                        <Paperclip className="h-3 w-3" />
                        <span>{att.fileName}</span>
                        <Download className="h-3 w-3" />
                      </a>
                    ))
                  ) : (
                    <Link
                      href="/login"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#2563EB]"
                    >
                      <Lock className="h-3 w-3" />
                      Sign in to download {projectAttachments.length} project attachment
                      {projectAttachments.length === 1 ? "" : "s"}
                    </Link>
                  )}
                </div>
              </div>
            ) : null}
          </Card>

          <ProjectActionsClient
            projectId={project.id}
            currency={project.currency}
            isAuthenticated={Boolean(actor)}
            isFreelancer={isFreelancer}
            isOwner={isOwner}
            isPublished={project.status === "PUBLISHED"}
            initialSaved={Boolean(savedRecord)}
            existingProposalStatus={existingProposal?.status ?? null}
          />
        </div>

        <aside className="space-y-4">
          <Card>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Project Summary
            </h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Budget</dt>
                <dd className="font-bold text-[#172554]">
                  {formatBudgetRange(
                    project.budgetMin,
                    project.budgetMax,
                    project.currency,
                    project.budgetType
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Experience Level</dt>
                <dd className="font-medium text-slate-800">{project.experienceLevel}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Expected Duration</dt>
                <dd className="font-medium text-slate-800">{project.durationLabel}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              About the Client
            </h2>
            <p className="mt-2 font-semibold text-[#172554]">
              {project.client.clientProfile?.displayName ?? project.client.name}
            </p>
            {project.client.clientProfile?.organization ? (
              <p className="text-xs text-slate-600">
                {project.client.clientProfile.organization}
              </p>
            ) : null}
            <p className="mt-2 text-xs text-slate-500">
              {project.client.clientProfile?.location || "Remote"} •{" "}
              {project.client._count.projects} projects posted
            </p>
          </Card>
        </aside>
      </div>
    </div>
  );
}
