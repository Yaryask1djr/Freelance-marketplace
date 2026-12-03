import Link from "next/link";
import { redirect } from "next/navigation";
import { getOptionalActor, hasRole } from "@/modules/auth/policies";
import { getUserFinancialSummary } from "@/modules/payments/payment.service";
import { formatMoney } from "@/lib/money";
import { formatUtcDateTime } from "@/lib/utils";
import { CLIENT_NAV } from "@/lib/nav-config";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { Card, StatusBadge } from "@/components/ui/Card";

export const dynamic = "force-dynamic";

export default async function ClientPaymentsPage() {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");
  if (!hasRole(actor, "CLIENT")) redirect("/dashboard");

  const summary = await getUserFinancialSummary(actor.id);

  return (
    <WorkspaceShell
      title="Client Payments"
      subtitle="Track milestone funding attempts, verified webhooks, and released payments."
      navItems={CLIENT_NAV}
    >
      <Card>
        <h2 className="text-base font-bold text-[#172554]">Payment Ledger History</h2>
        <div className="mt-4 space-y-3">
          {summary.payments.length === 0 ? (
            <p className="text-sm text-slate-600">
              No payment sessions initiated yet. Fund milestones from a contract page.
            </p>
          ) : (
            summary.payments.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm"
              >
                <div>
                  <Link
                    href={`/contracts/${p.contractId}`}
                    className="font-semibold text-[#172554] hover:text-[#2563EB]"
                  >
                    {p.contract.title} — {p.milestone?.title || "Milestone"}
                  </Link>
                  <p className="text-xs text-slate-500">
                    Ref: {p.providerRef} • Amount:{" "}
                    {formatMoney(p.amountMinor, p.currency)} •{" "}
                    {formatUtcDateTime(p.createdAt)}
                  </p>
                </div>
                <StatusBadge status={p.status} />
              </div>
            ))
          )}
        </div>
      </Card>
    </WorkspaceShell>
  );
}
