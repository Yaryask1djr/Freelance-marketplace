import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOptionalActor } from "@/modules/auth/policies";
import { formatBudgetRange } from "@/lib/money";
import { FREELANCER_NAV } from "@/lib/nav-config";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { Card, EmptyState, StatusBadge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function SavedProjectsPage() {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");

  const saved = await prisma.savedProject.findMany({
    where: { userId: actor.id },
    orderBy: { createdAt: "desc" },
    include: {
      project: true,
    },
  });

  return (
    <WorkspaceShell
      title="Saved Projects"
      subtitle="Bookmarked opportunities you want to revisit."
      navItems={FREELANCER_NAV}
    >
      {saved.length === 0 ? (
        <EmptyState
          title="No saved projects"
          description="Use the Save button on any project detail page to bookmark it here."
          action={
            <Link href="/projects">
              <Button size="sm">Browse Projects</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {saved.map((item) => (
            <Card key={item.id} className="flex items-center justify-between gap-4">
              <div>
                <Link
                  href={`/projects/${item.project.id}`}
                  className="font-semibold text-[#172554] hover:text-[#2563EB]"
                >
                  {item.project.title}
                </Link>
                <p className="mt-1 text-xs text-slate-500">
                  {formatBudgetRange(
                    item.project.budgetMin,
                    item.project.budgetMax,
                    item.project.currency,
                    item.project.budgetType
                  )}
                </p>
              </div>
              <StatusBadge status={item.project.status} />
            </Card>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
}
