import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Code2,
  FileText,
  Layers,
  Lock,
  Palette,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getOptionalActor } from "@/modules/auth/policies";
import { formatBudgetRange, formatMoney } from "@/lib/money";
import { Badge, Card, StatusBadge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { HeroTypewriterHeadline } from "@/components/shared/HeroTypewriterHeadline";
import { TypewriterCtaButton } from "@/components/shared/TypewriterCtaButton";

export const dynamic = "force-dynamic";

function CategoryIcon({ slug }: { slug: string }) {
  if (slug.includes("web") || slug.includes("software")) {
    return <Code2 className="h-5 w-5 text-white" />;
  }
  if (slug.includes("design") || slug.includes("ui")) {
    return <Palette className="h-5 w-5 text-white" />;
  }
  if (slug.includes("data") || slug.includes("analytics")) {
    return <BarChart3 className="h-5 w-5 text-white" />;
  }
  if (slug.includes("writing") || slug.includes("doc")) {
    return <FileText className="h-5 w-5 text-white" />;
  }
  return <Layers className="h-5 w-5 text-white" />;
}

function getCategoryIconAccent(slug: string, index: number): string {
  if (slug.includes("data") || slug.includes("analytics")) {
    return "bg-sky-400/25 ring-1 ring-sky-300/50";
  }
  if (slug.includes("writing") || slug.includes("doc")) {
    return "bg-emerald-400/25 ring-1 ring-emerald-300/50";
  }
  if (slug.includes("design") || slug.includes("ui")) {
    return "bg-indigo-400/30 ring-1 ring-indigo-300/50";
  }
  if (slug.includes("web") || slug.includes("software")) {
    return "bg-amber-400/25 ring-1 ring-amber-300/50";
  }
  const fallback = [
    "bg-sky-400/25 ring-1 ring-sky-300/50",
    "bg-emerald-400/25 ring-1 ring-emerald-300/50",
  ];
  return fallback[index % fallback.length]!;
}

function getInitials(name: string | null | undefined): string {
  if (!name) return "FM";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export default async function HomePage() {
  const actor = await getOptionalActor();

  const [
    categories,
    featuredProjects,
    featuredFreelancers,
    openProjectsCount,
    activeFreelancersCount,
    participantContract,
  ] = await Promise.all([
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
            freelancerContracts: {
              where: { status: "COMPLETED" },
              select: { id: true },
            },
          },
        },
        skills: { include: { skill: true } },
      },
    }),
    prisma.project.count({ where: { status: "PUBLISHED" } }),
    prisma.freelancerProfile.count({ where: { user: { status: "ACTIVE" } } }),
    actor
      ? prisma.contract.findFirst({
          where: {
            status: "ACTIVE",
            OR: [{ clientId: actor.id }, { freelancerId: actor.id }],
          },
          orderBy: { updatedAt: "desc" },
          include: {
            milestones: {
              orderBy: { orderIndex: "asc" },
              take: 2,
            },
          },
        })
      : Promise.resolve(null),
  ]);

  const workflowSteps = [
    {
      step: "01",
      title: "Publish a Clear Brief",
      desc: "Define deliverables, skills, budget range, and timeline in minutes.",
    },
    {
      step: "02",
      title: "Compare & Hire Once",
      desc: "Shortlist bids and freeze commercial terms into an atomic contract.",
    },
    {
      step: "03",
      title: "Fund & Track Milestones",
      desc: "Manage versioned deliverables, revisions, and private contract chat.",
    },
    {
      step: "04",
      title: "Release & Review",
      desc: "Approve completed milestones and post verified double-entry payouts.",
    },
  ];

  return (
    <div className="bg-[#F8FAFC]">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/30 bg-gradient-to-br from-[#0F172A] via-[#172554] to-[#1E3A8A] text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.28) 1px, transparent 0)",
            backgroundSize: "28px 28px",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-[#2563EB]/30 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-12 h-72 w-72 rounded-full bg-emerald-500/15 blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
            <div className="relative w-full">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-6 -inset-y-4 rounded-3xl bg-gradient-to-r from-[#2563EB]/35 via-sky-400/25 to-[#16A34A]/25 blur-2xl"
              />
              <div className="fm-floating-neon relative rounded-2xl border border-blue-400/40 bg-[#172554]/70 px-6 py-8 backdrop-blur-md sm:px-10 sm:py-10">
                <HeroTypewriterHeadline />
              </div>
            </div>

            <p className="mt-6 max-w-2xl text-balance text-base leading-relaxed text-blue-100/90 sm:text-lg">
              Post clear project briefs, compare proposals side by side, and
              manage every milestone from kickoff to payout.
            </p>

            <form
              action="/projects"
              method="GET"
              className="mt-7 flex w-full max-w-2xl flex-col gap-2.5 rounded-2xl border border-white/15 bg-white/10 p-2 backdrop-blur-md sm:flex-row"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  name="q"
                  placeholder="Search projects (e.g. Next.js, Design System, API)..."
                  aria-label="Search projects"
                  className="w-full rounded-xl border-0 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 shadow-xs"
                />
              </div>
              <Button
                type="submit"
                size="lg"
                className="whitespace-nowrap rounded-xl px-6 shadow-md"
              >
                Explore Projects
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-6 text-sm text-slate-200">
              <Link
                href="/freelancers"
                className="inline-flex items-center gap-2 font-medium hover:text-white hover:underline underline-offset-4"
              >
                <Users className="h-4 w-4 text-blue-300" />
                <span>Browse Vetted Talent</span>
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-2 font-medium hover:text-white hover:underline underline-offset-4"
              >
                <Sparkles className="h-4 w-4 text-emerald-300" />
                <span>Create Free Account</span>
              </Link>
              <Link
                href="/how-it-works"
                className="font-medium text-slate-300 hover:text-white hover:underline underline-offset-4"
              >
                How Milestones Work
              </Link>
            </div>

            <div className="mt-8 grid w-full max-w-lg grid-cols-3 gap-4 border-t border-white/15 pt-6">
              <div>
                <p className="text-2xl font-bold text-white">{openProjectsCount}</p>
                <p className="text-xs text-slate-300">Open Projects</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-white">
                  {activeFreelancersCount}
                </p>
                <p className="text-xs text-slate-300">Active Specialists</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-emerald-300">100%</p>
                <p className="text-xs text-slate-300">Audited Ledger</p>
              </div>
            </div>
          </div>

          {/* Contract Snapshot: strictly visible only to authorized contract participants */}
          {participantContract ? (
            <div className="mx-auto mt-12 max-w-3xl pt-2">
              <Link href={`/contracts/${participantContract.id}`} className="block group">
                <div className="rounded-2xl border border-white/15 bg-white/95 p-6 text-slate-900 shadow-2xl backdrop-blur-md transition-transform group-hover:-translate-y-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
                        <Lock className="h-3 w-3" />
                        Your Active Contract (Participants Only)
                      </span>
                      <h2 className="mt-0.5 text-base font-bold text-[#172554]">
                        {participantContract.title}
                      </h2>
                    </div>
                    <StatusBadge status={participantContract.status} />
                  </div>

                  {participantContract.milestones.length > 0 ? (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {participantContract.milestones.map((ms) => (
                        <div
                          key={ms.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-semibold text-[#172554]">
                              #{ms.orderIndex} · {ms.title}
                            </span>
                            <StatusBadge status={ms.status} />
                          </div>
                          <p className="mt-1.5 text-xs text-slate-600">
                            {formatMoney(ms.amountMinor, ms.currency)}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#172554] px-4 py-3 text-xs text-white">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Lock className="h-3.5 w-3.5 text-emerald-300" />
                      Open Private Contract Workspace
                    </span>
                    <span className="font-bold text-blue-200">
                      {formatMoney(
                        participantContract.totalAmountMinor,
                        participantContract.currency
                      )}{" "}
                      Total
                    </span>
                  </div>
                </div>
              </Link>
            </div>
          ) : null}
        </div>
      </section>

      {/* 4-Step Procurement Ribbon */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-2 md:grid-cols-4">
            {workflowSteps.map((item) => (
              <Card
                key={item.step}
                className="flex flex-col items-center border-slate-200/90 bg-[#F8FAFC] p-5 text-center transition-all duration-150 hover:-translate-y-0.5 hover:border-[#2563EB]/50 hover:shadow-md"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-xs font-bold text-[#2563EB] ring-1 ring-blue-200">
                  {item.step}
                </span>
                <h2 className="mt-3 text-sm font-bold text-[#172554]">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {item.desc}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
            Specialties
          </span>
          <h2 className="mt-1 text-2xl font-bold text-[#172554] sm:text-3xl">
            Browse by Category
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Explore active project opportunities across core disciplines.
          </p>
          <div className="mt-3">
            <Link
              href="/projects"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB] hover:underline"
            >
              View all projects
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="mx-auto mt-8 grid max-w-6xl gap-4 sm:grid-cols-2 md:grid-cols-4">
          {categories.map((cat, index) => {
            const iconAccent = getCategoryIconAccent(cat.slug, index);
            return (
              <Link key={cat.id} href={`/projects?category=${cat.slug}`} className="group">
                <Card className="flex h-full flex-col items-center justify-between rounded-2xl border-blue-400/30 bg-gradient-to-br from-[#172554] via-[#1E3A8A] to-[#2563EB] p-6 text-center text-white shadow-lg transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-blue-300/65 group-hover:shadow-xl">
                  <div className="flex flex-col items-center">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl backdrop-blur-xs ${iconAccent}`}
                    >
                      <CategoryIcon slug={cat.slug} />
                    </div>
                    <h3 className="mt-4 font-bold text-white">
                      {cat.name}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-blue-100/90">
                      {cat.description || "Explore active project opportunities."}
                    </p>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-white ring-1 ring-white/25 transition-colors group-hover:bg-white group-hover:text-[#172554]">
                    Explore
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured Open Projects */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
            Live Opportunities
          </span>
          <h2 className="mt-1 text-2xl font-bold text-[#172554] sm:text-3xl">
            Featured Open Projects
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Published briefs currently accepting proposals from qualified talent.
          </p>
          <div className="mt-3">
            <Link
              href="/projects"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB] hover:underline"
            >
              Browse directory
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="mx-auto mt-8 grid max-w-6xl gap-5 md:grid-cols-2">
          {featuredProjects.map((project) => (
            <Card
              key={project.id}
              className="group flex flex-col justify-between rounded-2xl border-blue-400/30 bg-gradient-to-br from-[#172554] via-[#1E3A8A] to-[#2563EB] p-6 text-white shadow-lg transition-all duration-150 hover:-translate-y-0.5 hover:border-blue-300/60 hover:shadow-xl"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    {project.category ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-blue-100 ring-1 ring-white/25">
                        <Briefcase className="h-3.5 w-3.5 text-sky-200" />
                        {project.category.name}
                      </span>
                    ) : null}
                    <Link
                      href={`/projects/${project.id}`}
                      className="block text-lg font-bold text-white transition-colors hover:text-blue-200"
                    >
                      {project.title}
                    </Link>
                  </div>
                  <Badge className="border-emerald-400/40 bg-emerald-500/20 text-emerald-200">
                    {project.status}
                  </Badge>
                </div>

                <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-blue-100/90">
                  {project.description}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {project.skills.map((ps) => (
                    <Badge
                      key={ps.id}
                      className="border-blue-300/30 bg-white/10 text-blue-100"
                    >
                      {ps.skill.name}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4 text-xs">
                <div className="flex items-center gap-3">
                  <span className="rounded-lg bg-white/15 px-2.5 py-1 font-bold text-white ring-1 ring-white/20">
                    {formatBudgetRange(
                      project.budgetMin,
                      project.budgetMax,
                      project.currency,
                      project.budgetType
                    )}
                  </span>
                  <span className="text-blue-200">
                    {project._count.proposals}{" "}
                    {project._count.proposals === 1 ? "proposal" : "proposals"}
                  </span>
                </div>
                <Link
                  href={`/projects/${project.id}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-3.5 py-1.5 font-semibold text-[#172554] shadow-xs transition-colors hover:bg-blue-50"
                >
                  View & Bid
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Featured Talent */}
      <section className="border-t border-blue-900/20 bg-gradient-to-br from-[#172554] via-[#1E40AF] to-[#2563EB] py-14 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center rounded-full border border-blue-300/30 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-blue-100">
              Independent Specialists
            </span>
            <h2 className="mt-3 text-2xl font-bold text-white sm:text-3xl">
              Featured Talent
            </h2>
            <p className="mt-1.5 text-sm text-blue-100/90">
              Verified professionals ready for structured milestone engagements.
            </p>
            <div className="mt-4">
              <Link
                href="/freelancers"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
              >
                Explore all talent
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="mx-auto mt-9 grid max-w-6xl gap-5 md:grid-cols-2">
            {featuredFreelancers.map((fl, index) => {
              const ratings = fl.user.reviewsReceived.map((r) => r.rating);
              const avg =
                ratings.length > 0
                  ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)
                  : null;

              const talentAccents = [
                {
                  topBorder: "border-t-4 border-t-[#2563EB]",
                  avatar: "from-[#172554] to-[#2563EB]",
                  cta: "bg-blue-50 text-[#2563EB] hover:bg-blue-100",
                },
                {
                  topBorder: "border-t-4 border-t-[#16A34A]",
                  avatar: "from-emerald-700 to-[#16A34A]",
                  cta: "bg-emerald-50 text-[#16A34A] hover:bg-emerald-100",
                },
                {
                  topBorder: "border-t-4 border-t-indigo-500",
                  avatar: "from-indigo-700 to-indigo-500",
                  cta: "bg-indigo-50 text-indigo-600 hover:bg-indigo-100",
                },
                {
                  topBorder: "border-t-4 border-t-[#D97706]",
                  avatar: "from-amber-700 to-[#D97706]",
                  cta: "bg-amber-50 text-[#D97706] hover:bg-amber-100",
                },
              ];
              const accent = talentAccents[index % talentAccents.length]!;

              return (
                <Card
                  key={fl.id}
                  className={`flex flex-col justify-between rounded-2xl border-white/20 bg-white p-6 text-slate-900 shadow-xl transition-all duration-150 hover:-translate-y-1 hover:shadow-2xl ${accent.topBorder}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <div
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-sm font-bold text-white shadow-md ${accent.avatar}`}
                        >
                          {getInitials(fl.user.name)}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/freelancers/${fl.user.id}`}
                              className="text-base font-bold text-[#172554] hover:text-[#2563EB]"
                            >
                              {fl.user.name}
                            </Link>
                            {fl.verified ? (
                              <Badge tone="success">Verified</Badge>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-sm font-medium text-slate-600">
                            {fl.headline}
                          </p>
                        </div>
                      </div>
                      <StatusBadge status={fl.availability} />
                    </div>

                    <p className="mt-3.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
                      {fl.bio}
                    </p>

                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {fl.skills.slice(0, 5).map((fs) => (
                        <Badge key={fs.id} tone="blue">
                          {fs.skill.name}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-slate-600">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-bold text-[#172554]">
                        {formatMoney(fl.hourlyRateMinor, fl.currency)}/hr
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Star className="h-3.5 w-3.5 text-[#D97706]" />
                        {avg ? `${avg} (${ratings.length})` : "New"}
                      </span>
                      {fl.location ? (
                        <span className="text-slate-500">• {fl.location}</span>
                      ) : null}
                    </div>
                    <Link
                      href={`/freelancers/${fl.user.id}`}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold transition-colors ${accent.cta}`}
                    >
                      View Profile
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Trust Architecture & Closing CTA */}
      <section className="border-t border-white/15 bg-gradient-to-b from-[#172554] via-[#1E3A8A] to-[#1D4ED8] text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="text-center">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              Trust Architecture
            </span>
            <h2 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
              Built on Backend Authority & Clear Agreements
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-blue-100/90">
              Every contract transition, milestone payment, and dispute decision is
              enforced server-side and recorded cleanly.
            </p>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            <Card className="border-blue-300/25 bg-[#172554]/60 text-white backdrop-blur-xs transition-colors hover:border-blue-200/50">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2563EB]/35 text-blue-200 ring-1 ring-blue-300/35">
                <FileText className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-bold text-white">
                Immutable Contract Snapshots
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-blue-100/90">
                Accepting a proposal atomically freezes agreed commercial terms and
                generates structured milestones—preventing silent edits or double-hiring.
              </p>
            </Card>
            <Card className="border-blue-300/25 bg-[#172554]/60 text-white backdrop-blur-xs transition-colors hover:border-blue-200/50">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/35">
                <Lock className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-bold text-white">
                Idempotent Ledger Tracking
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-blue-100/90">
                Verified provider events drive append-only debit/credit entries,
                keeping pending holds and available payouts strictly separated.
              </p>
            </Card>
            <Card className="border-blue-300/25 bg-[#172554]/60 text-white backdrop-blur-xs transition-colors hover:border-blue-200/50">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-400/20 text-sky-200 ring-1 ring-sky-300/35">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-bold text-white">
                Audited Disputes & Moderation
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-blue-100/90">
                Evidence attachments, support officer review queues, and role-gated
                audit logs protect both sides of every engagement.
              </p>
            </Card>
          </div>

          <div className="mx-auto mt-12 flex max-w-4xl flex-col items-center rounded-2xl border border-blue-300/30 bg-[#0F172A]/45 p-8 text-center text-white shadow-xl backdrop-blur-xs sm:p-10">
            <h3 className="text-2xl font-bold sm:text-3xl">
              Ready to launch your next project?
            </h3>
            <p className="mt-2 max-w-xl text-sm text-blue-100">
              Create a dual-capable account to hire specialists or deliver contracted milestones.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
              <TypewriterCtaButton />
              <Link href="/projects">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white/35 bg-transparent px-6 text-white hover:bg-white/10"
                >
                  Projects
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
