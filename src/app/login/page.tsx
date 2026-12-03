"use client";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FieldLabel, Input } from "@/components/ui/FormControls";

const DEMO_ACCOUNTS = [
  { label: "Client (Amara)", email: "client@marketplace.test" },
  { label: "Freelancer (Tunde)", email: "freelancer@marketplace.test" },
  { label: "Dual Role (Chidi)", email: "dual@marketplace.test" },
  { label: "Support Officer", email: "support@marketplace.test" },
  { label: "Admin", email: "admin@marketplace.test" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submitCredentials(targetEmail: string, targetPassword: string) {
    setError(null);
    setLoading(true);
    const res = await signIn("credentials", {
      email: targetEmail,
      password: targetPassword,
      redirect: false,
    });
    setLoading(false);

    if (res?.error) {
      setError("Invalid email, password, or suspended account.");
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await submitCredentials(email, password);
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <h1 className="text-2xl font-bold text-[#172554]">Sign in</h1>
        <p className="mt-1 text-sm text-slate-600">
          Access your client, freelancer, or staff workspace.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <FieldLabel htmlFor="email" required>
              Email Address
            </FieldLabel>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <div>
            <FieldLabel htmlFor="password" required>
              Password
            </FieldLabel>
            <Input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          {error ? <p className="text-sm text-[#DC2626]">{error}</p> : null}

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </Button>
        </form>

        <div className="mt-4 flex items-center justify-between text-xs">
          <Link href="/forgot-password" className="text-[#2563EB] hover:underline">
            Forgot password?
          </Link>
          <Link href="/register" className="text-[#2563EB] hover:underline">
            Create an account
          </Link>
        </div>

        <div className="mt-6 border-t border-slate-200 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Seeded Demo Accounts (Password123!)
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.email}
                type="button"
                onClick={() => {
                  setEmail(acct.email);
                  setPassword("Password123!");
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
              >
                {acct.label}
              </button>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
