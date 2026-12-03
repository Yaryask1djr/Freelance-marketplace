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
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="flex items-center gap-2 text-lg font-bold tracking-tight text-[#172554]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#172554] text-sm font-bold text-white">
              FM
            </span>
            <span>FreelanceMarket</span>
          </Link>

          <nav className="hidden items-center gap-5 md:flex" aria-label="Main navigation">
            {publicLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "text-sm font-medium transition-colors",
                  pathname.startsWith(item.href)
                    ? "text-[#2563EB]"
                    : "text-slate-600 hover:text-[#172554]"
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="hidden items-center gap-3 md:flex">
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
