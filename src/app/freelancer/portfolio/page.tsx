import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOptionalActor, hasRole } from "@/modules/auth/policies";
import { FREELANCER_NAV } from "@/lib/nav-config";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { PortfolioManagerClient } from "@/components/profiles/PortfolioManagerClient";

export const dynamic = "force-dynamic";

export default async function FreelancerPortfolioPage() {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");
  if (!hasRole(actor, "FREELANCER")) redirect("/dashboard");

  const profile = await prisma.freelancerProfile.findUnique({
    where: { userId: actor.id },
    include: {
      portfolioItems: {
        include: { assets: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return (
    <WorkspaceShell
      title="Portfolio Management"
      subtitle="Publish case studies and validated project attachments to your public profile."
      navItems={FREELANCER_NAV}
    >
      <PortfolioManagerClient items={profile?.portfolioItems ?? []} />
    </WorkspaceShell>
  );
}
