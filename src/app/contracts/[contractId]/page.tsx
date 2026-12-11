import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getOptionalActor } from "@/modules/auth/policies";
import { getContractForActor } from "@/modules/contracts/contract.service";
import { formatMoney } from "@/lib/money";
import { createSignedFileUrl } from "@/lib/storage";
import { formatUtcDate, safeJsonParse } from "@/lib/utils";
import { Badge, Card, StatusBadge } from "@/components/ui/Card";
import { ContractWorkspaceClient } from "@/components/contracts/ContractWorkspaceClient";

export const dynamic = "force-dynamic";

export default async function ContractDetailPage({
  params,
}: {
  params: Promise<{ contractId: string }>;
}) {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");
  const { contractId } = await params;

  let contract;
  try {
    contract = await getContractForActor(actor, contractId);
  } catch {
    notFound();
  }

  const isClient = contract.clientId === actor.id;
  const isFreelancer = contract.freelancerId === actor.id;
  const terms = safeJsonParse<Record<string, unknown>>(
    contract.termsSnapshotJson,
    {}
  );
  const conversationId = contract.conversations[0]?.id ?? null;
  const userAlreadyReviewed = contract.reviews.some(
    (r) => r.reviewerId === actor.id
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/contracts" className="text-sm text-[#2563EB] hover:underline">
          ← Back to Contracts
        </Link>
        {conversationId ? (
          <Link
            href={`/messages?conversationId=${conversationId}`}
            className="text-sm font-medium text-[#2563EB] hover:underline"
          >
            Open Contract Messages →
          </Link>
        ) : null}
      </div>

      <Card>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-[#172554]">{contract.title}</h1>
              <StatusBadge status={contract.status} />
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Client: <strong>{contract.client.name}</strong> • Freelancer:{" "}
              <strong>{contract.freelancer.name}</strong>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Started {formatUtcDate(contract.startedAt)}
              {contract.completedAt
                ? ` • Completed ${formatUtcDate(contract.completedAt)}`
                : ""}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-slate-500">Total Agreed Value</p>
            <p className="text-xl font-bold text-[#172554]">
              {formatMoney(contract.totalAmountMinor, contract.currency)}
            </p>
            <Badge tone="navy" className="mt-1">
              Immutable Terms Snapshot
            </Badge>
          </div>
        </div>

        <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
          <summary className="cursor-pointer font-semibold text-[#172554]">
            View Agreed Commercial Snapshot
          </summary>
          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap">
            {JSON.stringify(terms, null, 2)}
          </pre>
        </details>
      </Card>

      <ContractWorkspaceClient
        contractId={contract.id}
        contractStatus={contract.status}
        currency={contract.currency}
        isClient={isClient}
        isFreelancer={isFreelancer}
        milestones={contract.milestones.map((m) => ({
          id: m.id,
          title: m.title,
          description: m.description,
          orderIndex: m.orderIndex,
          amountMinor: m.amountMinor,
          currency: m.currency,
          status: m.status,
          deliverables: m.deliverables.map((d) => {
            const rawKeys = safeJsonParse<string[]>(d.attachmentKeysJson, []);
            return {
              id: d.id,
              version: d.version,
              notes: d.notes,
              createdAt: d.createdAt.toISOString(),
              attachments: rawKeys
                .filter((k): k is string => typeof k === "string" && k.length > 0)
                .map((fileKey) => ({
                  fileKey,
                  fileName: fileKey.replace(/^[a-z]+-[0-9a-f-]+/i, "attachment") === fileKey ? fileKey : fileKey,
                  downloadUrl: createSignedFileUrl(fileKey, 600),
                })),
            };
          }),
          payments: m.payments.map((p) => ({
            id: p.id,
            status: p.status,
            amountMinor: p.amountMinor,
            providerRef: p.providerRef,
          })),
        }))}
        disputes={contract.disputes.map((d) => ({
          id: d.id,
          reason: d.reason,
          status: d.status,
          resolutionNotes: d.resolutionNotes,
          evidence: d.evidence.map((ev) => ({
            id: ev.id,
            summary: ev.summary,
            fileName: ev.fileName,
            downloadUrl: ev.fileKey ? createSignedFileUrl(ev.fileKey, 600) : null,
          })),
        }))}
        reviews={contract.reviews.map((r) => ({
          id: r.id,
          rating: r.rating,
          comment: r.comment,
          reviewerId: r.reviewerId,
        }))}
        userAlreadyReviewed={userAlreadyReviewed}
      />
    </div>
  );
}
