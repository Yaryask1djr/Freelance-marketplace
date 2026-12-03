import { redirect } from "next/navigation";
import { getOptionalActor, hasRole } from "@/modules/auth/policies";
import { getUserFinancialSummary } from "@/modules/payments/payment.service";
import { formatMoney } from "@/lib/money";
import { formatUtcDateTime } from "@/lib/utils";
import { FREELANCER_NAV } from "@/lib/nav-config";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { Card, StatusBadge } from "@/components/ui/Card";
import { RequestPayoutClient } from "@/components/payments/RequestPayoutClient";

export const dynamic = "force-dynamic";

export default async function FreelancerEarningsPage() {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");
  if (!hasRole(actor, "FREELANCER")) redirect("/dashboard");

  const summary = await getUserFinancialSummary(actor.id);

  return (
    <WorkspaceShell
      title="Earnings & Ledger"
      subtitle="Pending milestone holds are strictly separated from withdrawable funds."
      navItems={FREELANCER_NAV}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Pending / Unreleased Balance
          </p>
          <p className="mt-1 text-2xl font-bold text-[#D97706]">
            {formatMoney(summary.pendingBalanceMinor, "NGN")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Held until milestone approval and server-side release.
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Available Balance (Withdrawable)
          </p>
          <p className="mt-1 text-2xl font-bold text-[#16A34A]">
            {formatMoney(summary.availableBalanceMinor, "NGN")}
          </p>
          <div className="mt-3">
            <RequestPayoutClient availableMinor={summary.availableBalanceMinor} />
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <h2 className="text-base font-bold text-[#172554]">Payment History</h2>
        <div className="mt-4 space-y-3">
          {summary.payments.length === 0 ? (
            <p className="text-sm text-slate-600">No payments recorded yet.</p>
          ) : (
            summary.payments.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-[#172554]">
                    {p.contract.title} — {p.milestone?.title || "Contract Payment"}
                  </p>
                  <p className="text-xs text-slate-500">
                    Gross: {formatMoney(p.amountMinor, p.currency)} • Fee:{" "}
                    {formatMoney(p.platformFeeMinor, p.currency)} • Net:{" "}
                    <strong>{formatMoney(p.netAmountMinor, p.currency)}</strong>
                  </p>
                </div>
                <StatusBadge status={p.status} />
              </div>
            ))
          )}
        </div>
      </Card>

      <Card className="mt-6">
        <h2 className="text-base font-bold text-[#172554]">Payouts</h2>
        <div className="mt-4 space-y-2">
          {summary.payouts.length === 0 ? (
            <p className="text-sm text-slate-600">No payouts requested yet.</p>
          ) : (
            summary.payouts.map((po) => (
              <div
                key={po.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm"
              >
                <div>
                  <span className="font-semibold text-[#172554]">
                    {formatMoney(po.amountMinor, po.currency)}
                  </span>
                  <span className="ml-2 text-xs text-slate-500">
                    {po.providerRef} • {formatUtcDateTime(po.createdAt)}
                  </span>
                </div>
                <StatusBadge status={po.status} />
              </div>
            ))
          )}
        </div>
      </Card>
    </WorkspaceShell>
  );
}
