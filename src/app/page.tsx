import Link from "next/link";
import { ArrowRight, CheckCircle2, FileText, Lock, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatBudgetRange } from "@/lib/money";
import { Badge, Card, StatusBadge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [categories, featuredProjects, featuredFreelancers] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      take: 6,
    }),
    prisma.project.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { createdAt: "desc" },
      take: 4,
      include: {
        category: true,
        skills: { include: { skill: true } },
        client: { select: { name: true, clientProfile: true } },
        _count: { select: { proposals: true } },
      },
    }),
    prisma.freelancerProfile.findMany({
      where: { user: { status: "ACTIVE" } },
      orderBy: [{ verified: "desc" }, { updatedAt: "desc" }],
      take: 4,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            reviewsReceived: { select: { rating: true } },
          },
        },
        skills: { include: { skill: true } },
      },
    }),
  ]);

  return (
    <div>
      <section className="border-b border-slate-200 bg-[#172554] text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="max-w-3xl">
            <Badge tone="blue" className="mb-4 border-blue-400/30 bg-blue-500/20 text-blue-100">
              Milestone-Driven Project Procurement
            </Badge>
            <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
              Hire trusted professionals and manage delivery in one workspace.
            </h1>
            <p className="mt-4 text-base text-slate-200 sm:text-lg">
              Publish structured project briefs, evaluate transparent proposals,
              lock in immutable contract terms, and collaborate through traceable
              milestones.
            </p>

            <form
              action="/projects"
              method="GET"
              className="mt-8 flex flex-col gap-3 sm:flex-row"
            >
              <input
                type="search"
                name="q"
                placeholder="Search projects (e.g. Next.js, Design System, API)..."
                aria-label="Search projects"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400"
              />
              <Button type="submit" size="lg" className="whitespace-nowrap">
                Explore Projects
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <div className="mt-6 flex flex-wrap gap-4 text-sm text-slate-300">
              <Link href="/freelancers" className="underline-offset-4 hover:text-white hover:underline">
                Browse Vetted Talent
              </Link>
              <span>•</span>
              <Link href="/register" className="underline-offset-4 hover:text-white hover:underline">
                Create Free Account
              </Link>
              <span>•</span>
              <Link href="/how-it-works" className="underline-offset-4 hover:text-white hover:underline">
                How Milestones Work
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-[#172554]">Browse by Category</h2>
          <Link href="/projects" className="text-sm font-medium text-[#2563EB] hover:underline">
            View all projects
          </Link>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((cat) => (
            <Link key={cat.id} href={`/projects?category=${cat.slug}`}>
              <Card className="h-full transition-colors hover:border-[#2563EB]">
                <h3 className="font-semibold text-[#172554]">{cat.name}</h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  {cat.description || "Explore active project opportunities."}
                </p>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-[#172554]">Featured Open Projects</h2>
            <p className="text-sm text-slate-600">
              Published briefs currently accepting proposals.
            </p>
          </div>
          <Link href="/projects" className="text-sm font-medium text-[#2563EB] hover:underline">
            Browse directory
          </Link>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {featuredProjects.map((project) => (
            <Card key={project.id} className="flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <Link
                    href={`/projects/${project.id}`}
                    className="text-base font-semibold text-[#172554] hover:text-[#2563EB]"
                  >
                    {project.title}
                  </Link>
                  <StatusBadge status={project.status} />
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                  {project.description}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {project.skills.map((ps) => (
                    <Badge key={ps.id} tone="navy">
                      {ps.skill.name}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
                <span className="font-semibold text-slate-800">
                  {formatBudgetRange(
                    project.budgetMin,
                    project.budgetMax,
                    project.currency,
                    project.budgetType
                  )}
                </span>
                <span>
                  {project._count.proposals}{" "}
                  {project._count.proposals === 1 ? "proposal" : "proposals"}
                </span>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-[#172554]">Featured Talent</h2>
            <p className="text-sm text-slate-600">
              Independent professionals ready for milestone engagements.
            </p>
          </div>
          <Link href="/freelancers" className="text-sm font-medium text-[#2563EB] hover:underline">
            Explore talent
          </Link>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {featuredFreelancers.map((fl) => (
            <Card key={fl.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Link
                    href={`/freelancers/${fl.user.id}`}
                    className="text-base font-semibold text-[#172554] hover:text-[#2563EB]"
                  >
                    {fl.user.name}
                  </Link>
                  <p className="text-sm font-medium text-slate-700">{fl.headline}</p>
                </div>
                <StatusBadge status={fl.availability} />
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-slate-600">{fl.bio}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {fl.skills.slice(0, 5).map((fs) => (
                  <Badge key={fs.id} tone="blue">
                    {fs.skill.name}
                  </Badge>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <h2 className="text-center text-2xl font-bold text-[#172554]">
            Built on Backend Authority & Clear Agreements
          </h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            <Card>
              <FileText className="h-6 w-6 text-[#2563EB]" />
              <h3 className="mt-3 font-semibold text-[#172554]">
                Immutable Contract Snapshots
              </h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Accepting a proposal atomically freezes agreed commercial terms and
                generates structured milestones.
              </p>
            </Card>
            <Card>
              <Lock className="h-6 w-6 text-[#16A34A]" />
              <h3 className="mt-3 font-semibold text-[#172554]">
                Idempotent Ledger Tracking
              </h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Verified provider events drive append-only debit/credit entries,
                keeping pending and available balances strictly separated.
              </p>
            </Card>
            <Card>
              <ShieldCheck className="h-6 w-6 text-[#172554]" />
              <h3 className="mt-3 font-semibold text-[#172554]">
                Audited Disputes & Moderation
              </h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Evidence uploads, support officer review queues, and role-gated
                audit logs protect both sides of every contract.
              </p>
            </Card>
          </div>
          <div className="mt-8 flex justify-center gap-3">
            <Link href="/register">
              <Button size="lg">
                <CheckCircle2 className="h-4 w-4" />
                Start Hiring or Freelancing
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
