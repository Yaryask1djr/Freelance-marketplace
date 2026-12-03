"use client";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FieldLabel, Input } from "@/components/ui/FormControls";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [asClient, setAsClient] = useState(true);
  const [asFreelancer, setAsFreelancer] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const roles: Array<"CLIENT" | "FREELANCER"> = [];
    if (asClient) roles.push("CLIENT");
    if (asFreelancer) roles.push("FREELANCER");

    if (roles.length === 0) {
      setError("Please select at least one role (Client or Freelancer).");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, roles }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message || "Registration failed.");
        setLoading(false);
        return;
      }

      if (json.data.verificationTokenDevPreview) {
        setDevToken(json.data.verificationTokenDevPreview);
      }

      await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (!json.data.verificationTokenDevPreview) {
        router.push("/dashboard");
      }
    } catch {
      setError("Network error while creating account.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <h1 className="text-2xl font-bold text-[#172554]">Create Account</h1>
        <p className="mt-1 text-sm text-slate-600">
          One account can hold both Client and Freelancer profiles.
        </p>

        {devToken ? (
          <div className="mt-4 space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm">
            <p className="font-semibold text-emerald-900">
              Account created and signed in!
            </p>
            <p className="text-emerald-800">
              Development email verification link ready:
            </p>
            <Link
              href={`/verify-email?token=${encodeURIComponent(devToken)}`}
              className="block font-medium text-[#2563EB] underline"
            >
              Verify Email Now
            </Link>
            <Button
              size="sm"
              onClick={() => router.push("/dashboard")}
              className="mt-2"
            >
              Continue to Workspace
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <FieldLabel htmlFor="name" required>
                Full Name
              </FieldLabel>
              <Input
                id="name"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jane Doe"
              />
            </div>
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
                placeholder="jane@company.com"
              />
            </div>
            <div>
              <FieldLabel htmlFor="password" required>
                Password (min 8 characters)
              </FieldLabel>
              <Input
                id="password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <div>
              <FieldLabel required>Account Roles</FieldLabel>
              <div className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={asClient}
                    onChange={(e) => setAsClient(e.target.checked)}
                  />
                  <span>Client — post projects and hire talent</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={asFreelancer}
                    onChange={(e) => setAsFreelancer(e.target.checked)}
                  />
                  <span>Freelancer — submit proposals and deliver work</span>
                </label>
              </div>
            </div>

            {error ? <p className="text-sm text-[#DC2626]">{error}</p> : null}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Creating account..." : "Create Account"}
            </Button>
          </form>
        )}

        <p className="mt-4 text-center text-xs text-slate-600">
          Already registered?{" "}
          <Link href="/login" className="text-[#2563EB] hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
