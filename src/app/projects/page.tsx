import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { listPublicProjects } from "@/modules/projects/project.service";
import { formatBudgetRange } from "@/lib/money";
import { formatUtcDate } from "@/lib/utils";
import { Badge, Card, EmptyState, StatusBadge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/FormControls";

export const dynamic = "force-dynamic";

export default async function ProjectsDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? "1") || 1);

  function buildPageHref(nextPage: number): string {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      if (k !== "page" && v) params.set(k, v);
    }
    params.set("page", String(nextPage));
    return `/projects?${params.toString()}`;
  }

  const [result, categories, skills] = await Promise.all([
    listPublicProjects({
      q: sp.q,
      category: sp.category,
      skill: sp.skill,
      budgetType: sp.budgetType,
      experienceLevel: sp.experienceLevel,
      sort: (sp.sort as "newest" | "budget_high" | "budget_low") ?? "newest",
      page,
      limit: 10,
    }),
    prisma.category.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.skill.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#172554]">Project Directory</h1>
          <p className="text-sm text-slate-600">
            {result.total} published {result.total === 1 ? "project" : "projects"} open for proposals
          </p>
        </div>
        <Link href="/client/projects/new">
          <Button variant="primary">Post a Project</Button>
        </Link>
      </div>

      <Card className="mb-6">
        <form method="GET" className="grid gap-3 md:grid-cols-6">
          <Input
            name="q"
            defaultValue={sp.q ?? ""}
            placeholder="Search keyword..."
            className="md:col-span-2"
          />
          <Select name="category" defaultValue={sp.category ?? ""}>
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select name="skill" defaultValue={sp.skill ?? ""}>
            <option value="">All Skills</option>
            {skills.map((s) => (
              <option key={s.id} value={s.slug}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select name="budgetType" defaultValue={sp.budgetType ?? ""}>
            <option value="">Any Budget Type</option>
            <option value="FIXED">Fixed Price</option>
            <option value="HOURLY">Hourly Rate</option>
          </Select>
          <div className="flex gap-2">
            <Select name="sort" defaultValue={sp.sort ?? "newest"}>
              <option value="newest">Newest</option>
              <option value="budget_high">Highest Budget</option>
              <option value="budget_low">Lowest Budget</option>
            </Select>
            <Button type="submit" variant="secondary">
              Filter
            </Button>
          </div>
        </form>
      </Card>

      {result.items.length === 0 ? (
        <EmptyState
          title="No matching projects found"
          description="Try clearing your search filters or check back soon for newly published opportunities."
          action={
            <Link href="/projects">
              <Button variant="outline">Reset Filters</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {result.items.map((project) => (
            <Card key={project.id}>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/projects/${project.id}`}
                      className="text-lg font-semibold text-[#172554] hover:text-[#2563EB]"
                    >
                      {project.title}
                    </Link>
                    <StatusBadge status={project.status} />
                    {project.category ? (
                      <Badge tone="neutral">{project.category.name}</Badge>
                    ) : null}
                  </div>
                  <p className="line-clamp-2 text-sm text-slate-600">
                    {project.description}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {project.skills.map((ps) => (
                      <Badge key={ps.id} tone="blue">
                        {ps.skill.name}
                      </Badge>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-500">
                    <span>
                      Client:{" "}
                      {project.client.clientProfile?.displayName ?? project.client.name}
                    </span>
                    <span>Level: {project.experienceLevel}</span>
                    <span>Duration: {project.durationLabel}</span>
                    <span>Posted {formatUtcDate(project.createdAt)}</span>
                    <span>
                      {project._count.proposals}{" "}
                      {project._count.proposals === 1 ? "proposal" : "proposals"}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                  <p className="text-base font-bold text-[#172554]">
                    {formatBudgetRange(
                      project.budgetMin,
                      project.budgetMax,
                      project.currency,
                      project.budgetType
                    )}
                  </p>
                  <span className="text-xs text-slate-500">{project.budgetType}</span>
                  <Link href={`/projects/${project.id}`}>
                    <Button size="sm">View & Bid</Button>
                  </Link>
                </div>
              </div>
            </Card>
          ))}

          {result.totalPages > 1 ? (
            <div className="flex items-center justify-between pt-4">
              <p className="text-sm text-slate-600">
                Page {result.page} of {result.totalPages}
              </p>
              <div className="flex gap-2">
                {result.page > 1 && (
                  <Link href={buildPageHref(result.page - 1)}>
                    <Button variant="outline" size="sm">
                      Previous
                    </Button>
                  </Link>
                )}
                {result.page < result.totalPages && (
                  <Link href={buildPageHref(result.page + 1)}>
                    <Button variant="outline" size="sm">
                      Next
                    </Button>
                  </Link>
                )}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
