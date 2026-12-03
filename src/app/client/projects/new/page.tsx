import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOptionalActor, hasRole } from "@/modules/auth/policies";
import { CLIENT_NAV } from "@/lib/nav-config";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { NewProjectFormClient } from "@/components/projects/NewProjectFormClient";

export const dynamic = "force-dynamic";

export default async function NewProjectPage() {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");
  if (!hasRole(actor, "CLIENT")) redirect("/dashboard");

  const [categories, skills] = await Promise.all([
    prisma.category.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.skill.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <WorkspaceShell
      title="Post a Project"
      subtitle="Define clear scope, skills, budget range, and timeline."
      navItems={CLIENT_NAV}
    >
      <NewProjectFormClient categories={categories} skills={skills} />
    </WorkspaceShell>
  );
}
