import Link from "next/link";
import { ArrowUpRight, ShieldCheck } from "lucide-react";

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="relative mt-16 overflow-hidden border-t border-blue-400/25 bg-gradient-to-br from-[#0F172A] via-[#172554] to-[#1D4ED8] text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-12 h-64 w-64 rounded-full bg-[#2563EB]/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-8 h-56 w-56 rounded-full bg-sky-400/15 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-5">
          <div className="md:col-span-2">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-sky-400 text-sm font-bold text-white shadow-md ring-1 ring-white/25">
                FM
              </span>
              <span className="text-lg font-bold tracking-tight text-white">
                FreelanceMarket
              </span>
            </Link>

            <p className="mt-3 max-w-sm text-sm leading-relaxed text-blue-100/90">
              Hire trusted talent, track project milestones, and collaborate in
              one place.
            </p>

            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-blue-100 backdrop-blur-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
              Milestone-Protected Procurement
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              Marketplace
            </p>
            <ul className="mt-3.5 space-y-2.5 text-sm text-white/85">
              <li>
                <Link
                  href="/projects"
                  className="inline-flex items-center gap-1 transition-colors hover:text-white hover:underline underline-offset-4"
                >
                  Browse Projects
                </Link>
              </li>
              <li>
                <Link
                  href="/freelancers"
                  className="inline-flex items-center gap-1 transition-colors hover:text-white hover:underline underline-offset-4"
                >
                  Explore Talent
                </Link>
              </li>
              <li>
                <Link
                  href="/how-it-works"
                  className="inline-flex items-center gap-1 transition-colors hover:text-white hover:underline underline-offset-4"
                >
                  How It Works
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              Trust & Safety
            </p>
            <ul className="mt-3.5 space-y-2.5 text-sm text-white/85">
              <li>
                <Link
                  href="/legal"
                  className="inline-flex items-center gap-1 transition-colors hover:text-white hover:underline underline-offset-4"
                >
                  Terms & Privacy
                </Link>
              </li>
              <li>
                <Link
                  href="/support"
                  className="inline-flex items-center gap-1 transition-colors hover:text-white hover:underline underline-offset-4"
                >
                  Support & Reporting
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              Get Started
            </p>
            <ul className="mt-3.5 space-y-2.5 text-sm text-white/85">
              <li>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1 font-medium text-white transition-colors hover:text-blue-200 hover:underline underline-offset-4"
                >
                  Create Account
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </li>
              <li>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1 transition-colors hover:text-white hover:underline underline-offset-4"
                >
                  Sign In
                </Link>
              </li>
              <li>
                <Link
                  href="/client/projects/new"
                  className="inline-flex items-center gap-1 transition-colors hover:text-white hover:underline underline-offset-4"
                >
                  Post a Project
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/15 pt-6 text-xs text-blue-100/80 sm:flex-row">
          <p>&copy; {currentYear} FreelanceMarket. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <Link href="/legal" className="hover:text-white hover:underline underline-offset-4">
              Privacy & Terms
            </Link>
            <span>•</span>
            <Link href="/support" className="hover:text-white hover:underline underline-offset-4">
              Help & Support
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
