import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createSignedFileUrl } from "@/lib/storage";
import { getOptionalActor, hasRole } from "@/modules/auth/policies";
import { getAdminOverviewMetrics } from "@/modules/admin/admin.service";
import { formatMoney } from "@/lib/money";
import { ADMIN_NAV } from "@/lib/nav-config";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { Card } from "@/components/ui/Card";
import { AdminConsoleClient } from "@/components/admin/AdminConsoleClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const actor = await getOptionalActor();
  if (!actor) redirect("/login");
  const isAdmin = hasRole(actor, "ADMIN");
  const isSupport = hasRole(actor, "SUPPORT");
  if (!isAdmin && !isSupport) redirect("/dashboard");

  const [metrics, users, disputes, reports, payments, auditLogs, categories] =
    await Promise.all([
      getAdminOverviewMetrics(actor),
      isAdmin
        ? prisma.user.findMany({
            orderBy: { createdAt: "desc" },
            take: 25,
            include: { roles: { select: { role: true } } },
          })
        : Promise.resolve([]),
      prisma.dispute.findMany({
        orderBy: { createdAt: "desc" },
        take: 20,
        include: {
          contract: { select: { title: true } },
          evidence: { orderBy: { createdAt: "asc" } },
        },
      }),
      prisma.report.findMany({
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      isAdmin
        ? prisma.payment.findMany({
            orderBy: { createdAt: "desc" },
            take: 15,
          })
        : Promise.resolve([]),
      prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 25,
        include: { actor: { select: { email: true } } },
      }),
      prisma.category.findMany({ orderBy: { name: "asc" } }),
    ]);

  return (
    <WorkspaceShell
      title={isAdmin ? "Administration & Operations" : "Support Officer Queue"}
      subtitle="Platform metrics, moderation, dispute resolution, and audit trail."
      navItems={ADMIN_NAV}
    >
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs text-slate-500">Registered Users</p>
          <p className="mt-1 text-2xl font-bold text-[#172554]">
            {metrics.totalUsers}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Published Projects</p>
          <p className="mt-1 text-2xl font-bold text-[#172554]">
            {metrics.publishedProjects}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Open Disputes / Reports</p>
          <p className="mt-1 text-2xl font-bold text-[#DC2626]">
            {metrics.openDisputes} / {metrics.openReports}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Verified Volume (Fees)</p>
          <p className="mt-1 text-xl font-bold text-[#16A34A]">
            {formatMoney(metrics.verifiedVolumeMinor, "NGN")}
          </p>
          <p className="text-xs text-slate-500">
            Fees: {formatMoney(metrics.platformFeesMinor, "NGN")}
          </p>
        </Card>
      </div>

      <AdminConsoleClient
        isAdmin={isAdmin}
        users={users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          status: u.status,
          roles: u.roles.map((r) => r.role),
        }))}
        disputes={disputes.map((d) => ({
          id: d.id,
          contractId: d.contractId,
          reason: d.reason,
          description: d.description,
          status: d.status,
          contractTitle: d.contract.title,
          evidence: d.evidence.map((ev) => ({
            id: ev.id,
            summary: ev.summary,
            fileName: ev.fileName,
            downloadUrl: ev.fileKey ? createSignedFileUrl(ev.fileKey, 600) : null,
          })),
        }))}
        reports={reports.map((r) => ({
          id: r.id,
          targetType: r.targetType,
          targetId: r.targetId,
          reason: r.reason,
          details: r.details,
          status: r.status,
        }))}
        payments={payments.map((p) => ({
          id: p.id,
          providerRef: p.providerRef,
          amountMinor: p.amountMinor,
          platformFeeMinor: p.platformFeeMinor,
          currency: p.currency,
          status: p.status,
        }))}
        auditLogs={auditLogs.map((l) => ({
          id: l.id,
          action: l.action,
          targetType: l.targetType,
          targetId: l.targetId,
          actorEmail: l.actor?.email ?? null,
          createdAt: l.createdAt.toISOString(),
        }))}
        categories={categories}
      />
    </WorkspaceShell>
  );
}
