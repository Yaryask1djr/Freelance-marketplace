import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOptionalActor } from "@/modules/auth/policies";
import { getUserAccountSummary } from "@/modules/profiles/profile.service";
import { ProfileSettingsClient } from "@/components/settings/ProfileSettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");

  const [summary, skills] = await Promise.all([
    getUserAccountSummary(actor.id),
    prisma.skill.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#172554]">Profile & Account Settings</h1>
        <p className="text-sm text-slate-600">
          Maintain your client and freelancer profiles, skills, and account status.
        </p>
      </div>
      <ProfileSettingsClient
        user={{
          id: summary.id,
          name: summary.name,
          email: summary.email,
          emailVerifiedAt: summary.emailVerifiedAt
            ? summary.emailVerifiedAt.toISOString()
            : null,
          clientProfile: summary.clientProfile,
          freelancerProfile: summary.freelancerProfile,
        }}
        roles={summary.roles.map((r) => r.role)}
        allSkills={skills}
      />
    </div>
  );
}
