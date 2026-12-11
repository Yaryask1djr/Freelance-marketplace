"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useState } from "react";
import {
  Bell,
  Briefcase,
  Menu,
  MessageSquare,
  Shield,
  UserCheck,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";

export function Navbar() {
  const { data: session } = useSession();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const roles = session?.user?.roles ?? [];
  const isClient = roles.includes("CLIENT");
  const isFreelancer = roles.includes("FREELANCER");
  const isStaff = roles.includes("ADMIN") || roles.includes("SUPPORT");

  const publicLinks = [
    { href: "/projects", label: "Find Projects" },
    { href: "/freelancers", label: "Find Talent" },
    { href: "/how-it-works", label: "How It Works" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-[74px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:px-8">
        <div className="flex items-center lg:justify-self-start">
          <Link
            href="/"
            aria-label="FreelanceMarket home"
            className="group inline-flex flex-col items-center gap-1 rounded-xl px-1 py-0.5 transition-opacity"
          >
            <span className="relative flex h-8 w-full items-center justify-center gap-1.5 overflow-hidden rounded-xl bg-gradient-to-br from-[#0F172A] via-[#1D4ED8] to-[#0EA5E9] px-3 shadow-[0_6px_18px_-4px_rgba(37,99,235,0.6),0_0_12px_rgba(56,189,248,0.28)] ring-1 ring-white/30 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-[0_10px_22px_-4px_rgba(37,99,235,0.75)]">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-1 top-0.5 h-2.5 rounded-t-lg bg-gradient-to-b from-white/30 to-transparent"
              />
              <span className="relative text-[15px] font-black leading-none tracking-[0.22em] text-white drop-shadow-[0_1px_2px_rgba(15,23,42,0.55)]">
                FM
              </span>
              <span
                aria-hidden="true"
                className="relative h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)] ring-1 ring-emerald-200/70"
              />
            </span>
            <span className="text-[11px] font-extrabold leading-none tracking-[0.06em] text-[#172554]">
              Freelance
              <span className="bg-gradient-to-r from-[#2563EB] to-[#0284C7] bg-clip-text text-transparent">
                Market
              </span>
            </span>
          </Link>
        </div>

        <nav
          className="hidden items-center gap-1.5 rounded-xl border border-blue-200/80 bg-blue-50/75 p-1 shadow-2xs md:flex lg:justify-self-center"
          aria-label="Main navigation"
        >
          {publicLinks.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all",
                  active
                    ? "bg-[#2563EB] font-semibold text-white shadow-xs"
                    : "bg-white/85 text-[#172554] ring-1 ring-slate-200/80 hover:bg-white hover:text-[#2563EB] hover:ring-blue-300"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex lg:justify-self-end">
          {session?.user ? (
            <>
              {isClient && (
                <Link
                  href="/client"
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium",
                    pathname.startsWith("/client")
                      ? "bg-blue-50 text-[#2563EB]"
                      : "text-slate-700 hover:bg-slate-100"
                  )}
                >
                  <Briefcase className="h-4 w-4" />
                  Client Hub
                </Link>
              )}
              {isFreelancer && (
                <Link
                  href="/freelancer"
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium",
                    pathname.startsWith("/freelancer")
                      ? "bg-blue-50 text-[#2563EB]"
                      : "text-slate-700 hover:bg-slate-100"
                  )}
                >
                  <UserCheck className="h-4 w-4" />
                  Freelancer Hub
                </Link>
              )}
              {isStaff && (
                <Link
                  href="/admin"
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium",
                    pathname.startsWith("/admin")
                      ? "bg-blue-50 text-[#2563EB]"
                      : "text-slate-700 hover:bg-slate-100"
                  )}
                >
                  <Shield className="h-4 w-4" />
                  Admin
                </Link>
              )}

              <Link
                href="/messages"
                aria-label="Messages"
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-[#172554]"
              >
                <MessageSquare className="h-4 w-4" />
              </Link>
              <Link
                href="/notifications"
                aria-label="Notifications"
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-[#172554]"
              >
                <Bell className="h-4 w-4" />
              </Link>
              <Link
                href="/settings"
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {session.user.name?.split(" ")[0] || "Account"}
              </Link>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => signOut({ callbackUrl: "/" })}
              >
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Sign in
                </Button>
              </Link>
              <Link href="/register">
                <Button variant="primary" size="sm">
                  Get Started
                </Button>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 md:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle navigation menu"
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-2">
            {publicLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {item.label}
              </Link>
            ))}
            {session?.user ? (
              <>
                <hr className="my-1 border-slate-200" />
                {isClient && (
                  <Link
                    href="/client"
                    onClick={() => setOpen(false)}
                    className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Client Workspace
                  </Link>
                )}
                {isFreelancer && (
                  <Link
                    href="/freelancer"
                    onClick={() => setOpen(false)}
                    className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Freelancer Workspace
                  </Link>
                )}
                {isStaff && (
                  <Link
                    href="/admin"
                    onClick={() => setOpen(false)}
                    className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Admin Workspace
                  </Link>
                )}
                <Link
                  href="/contracts"
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Contracts
                </Link>
                <Link
                  href="/messages"
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Messages
                </Link>
                <Link
                  href="/notifications"
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Notifications
                </Link>
                <Link
                  href="/settings"
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Profile & Settings
                </Link>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() => signOut({ callbackUrl: "/" })}
                >
                  Sign out
                </Button>
              </>
            ) : (
              <div className="mt-2 flex gap-2">
                <Link href="/login" className="flex-1" onClick={() => setOpen(false)}>
                  <Button variant="outline" className="w-full">
                    Sign in
                  </Button>
                </Link>
                <Link href="/register" className="flex-1" onClick={() => setOpen(false)}>
                  <Button variant="primary" className="w-full">
                    Register
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
