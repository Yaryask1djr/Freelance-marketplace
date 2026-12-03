"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FieldLabel, Input } from "@/components/ui/FormControls";

function ResetPasswordInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    const json = await res.json();
    if (json.ok) {
      setMessage("Password updated. You may now sign in.");
    } else {
      setError(json.error?.message || "Failed to reset password.");
    }
  }

  return (
    <Card>
      <h1 className="text-2xl font-bold text-[#172554]">Choose New Password</h1>
      {message ? (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-[#16A34A]">{message}</p>
          <Link href="/login">
            <Button>Sign in</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <FieldLabel htmlFor="password" required>
              New Password (min 8 chars)
            </FieldLabel>
            <Input
              id="password"
              type="password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error ? <p className="text-sm text-[#DC2626]">{error}</p> : null}
          <Button type="submit" className="w-full">
            Update Password
          </Button>
        </form>
      )}
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Suspense fallback={<Card>Loading...</Card>}>
        <ResetPasswordInner />
      </Suspense>
    </div>
  );
}
