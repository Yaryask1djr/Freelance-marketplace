import { redirect } from "next/navigation";
import { getOptionalActor, hasRole } from "@/modules/auth/policies";

export const dynamic = "force-dynamic";

export default async function DashboardRedirectPage() {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");

  if (hasRole(actor, "ADMIN") || hasRole(actor, "SUPPORT")) {
    redirect("/admin");
  }
  if (hasRole(actor, "CLIENT")) {
    redirect("/client");
  }
  if (hasRole(actor, "FREELANCER")) {
    redirect("/freelancer");
  }
  redirect("/settings");
}
