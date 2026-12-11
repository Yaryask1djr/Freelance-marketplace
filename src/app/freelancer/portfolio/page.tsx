import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createSignedFileUrl } from "@/lib/storage";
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

  const items = (profile?.portfolioItems ?? []).map((item) => ({
    ...item,
    assets: item.assets.map((asset) => ({
      id: asset.id,
      fileName: asset.fileName,
      downloadUrl: createSignedFileUrl(asset.fileKey, 600),
    })),
  }));

  return (
    <WorkspaceShell
      title="Portfolio Management"
      subtitle="Publish case studies and validated project attachments to your public profile."
      navItems={FREELANCER_NAV}
    >
      <PortfolioManagerClient items={items} />
    </WorkspaceShell>
  );
}
