import Link from "next/link";
import { redirect } from "next/navigation";
import { getOptionalActor } from "@/modules/auth/policies";
import { listContractsForActor } from "@/modules/contracts/contract.service";
import { formatMoney } from "@/lib/money";
import { formatUtcDate } from "@/lib/utils";
import { Card, EmptyState, StatusBadge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function ContractsListPage() {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");

  const contracts = await listContractsForActor(actor);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#172554]">Contracts</h1>
        <p className="text-sm text-slate-600">
          Your active, completed, and disputed agreements.
        </p>
      </div>

      {contracts.length === 0 ? (
        <EmptyState
          title="No contracts yet"
          description="Contracts are created automatically when a client accepts a freelancer proposal."
          action={
            <Link href="/projects">
              <Button size="sm">Browse Projects</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {contracts.map((c) => (
            <Card key={c.id} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/contracts/${c.id}`}
                    className="text-lg font-semibold text-[#172554] hover:text-[#2563EB]"
                  >
                    {c.title}
                  </Link>
                  <StatusBadge status={c.status} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Client: {c.client.name} • Freelancer: {c.freelancer.name} • Started{" "}
                  {formatUtcDate(c.startedAt)} • {c.milestones.length} milestones
                </p>
              </div>
              <div className="flex items-center gap-4">
                <span className="font-bold text-[#172554]">
                  {formatMoney(c.totalAmountMinor, c.currency)}
                </span>
                <Link href={`/contracts/${c.id}`}>
                  <Button size="sm">Open Workspace</Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
