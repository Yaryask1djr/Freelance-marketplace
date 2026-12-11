import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { listPublicFreelancers } from "@/modules/profiles/profile.service";
import { formatMoney } from "@/lib/money";
import { Badge, Card, EmptyState, StatusBadge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/FormControls";

export const dynamic = "force-dynamic";

export default async function FreelancersDirectoryPage({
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
    return `/freelancers?${params.toString()}`;
  }

  const [result, skills] = await Promise.all([
    listPublicFreelancers({
      q: sp.q,
      skill: sp.skill,
      experienceLevel: sp.experienceLevel,
      availability: sp.availability,
      page,
      limit: 12,
    }),
    prisma.skill.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#172554]">Freelancer Directory</h1>
        <p className="text-sm text-slate-600">
          Discover independent professionals by verified skills, experience, and availability.
        </p>
      </div>

      <Card className="mb-6">
        <form method="GET" className="grid gap-3 md:grid-cols-5">
          <Input
            name="q"
            defaultValue={sp.q ?? ""}
            placeholder="Search name, headline, bio..."
            className="md:col-span-2"
          />
          <Select name="skill" defaultValue={sp.skill ?? ""}>
            <option value="">All Skills</option>
            {skills.map((s) => (
              <option key={s.id} value={s.slug}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select name="availability" defaultValue={sp.availability ?? ""}>
            <option value="">Any Availability</option>
            <option value="AVAILABLE">Available</option>
            <option value="LIMITED">Limited</option>
          </Select>
          <Button type="submit" variant="secondary">
            Filter Talent
          </Button>
        </form>
      </Card>

      {result.items.length === 0 ? (
        <EmptyState
          title="No freelancers match your search"
          description="Try broadening your skill or availability filters."
          action={
            <Link href="/freelancers">
              <Button variant="outline">Clear Filters</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {result.items.map((fl) => {
            const ratings = fl.user.reviewsReceived.map((r) => r.rating);
            const avg =
              ratings.length > 0
                ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)
                : null;

            return (
              <Card key={fl.id} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/freelancers/${fl.user.id}`}
                        className="text-base font-semibold text-[#172554] hover:text-[#2563EB]"
                      >
                        {fl.user.name}
                      </Link>
                      {fl.verified ? (
                        <Badge tone="success" className="ml-2">
                          Verified
                        </Badge>
                      ) : null}
                    </div>
                    <StatusBadge status={fl.availability} />
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-700">
                    {fl.headline}
                  </p>
                  <p className="mt-2 line-clamp-3 text-sm text-slate-600">{fl.bio}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {fl.skills.slice(0, 5).map((fs) => (
                      <Badge key={fs.id} tone="navy">
                        {fs.skill.name}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <div>
                    <span className="font-semibold text-[#172554]">
                      {formatMoney(fl.hourlyRateMinor, fl.currency)}/hr
                    </span>
                    <span className="ml-2">
                      {avg ? `★ ${avg} (${ratings.length})` : "No reviews yet"}
                    </span>
                  </div>
                  <Link href={`/freelancers/${fl.user.id}`}>
                    <Button size="sm" variant="outline">
                      View Profile
                    </Button>
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {result.totalPages > 1 ? (
        <div className="mt-6 flex items-center justify-between">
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
  );
}
