"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FieldLabel, Input } from "@/components/ui/FormControls";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    setDone(true);
    if (json.ok && json.data?.resetTokenDevPreview) {
      setDevToken(json.data.resetTokenDevPreview);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <h1 className="text-2xl font-bold text-[#172554]">Reset Password</h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter your email to receive a password reset link.
        </p>

        {done ? (
          <div className="mt-4 space-y-3 text-sm text-slate-700">
            <p>
              If an active account matches that email, a reset link has been
              dispatched.
            </p>
            {devToken ? (
              <Link
                href={`/reset-password?token=${encodeURIComponent(devToken)}`}
                className="block font-medium text-[#2563EB] underline"
              >
                Open Dev Reset Link
              </Link>
            ) : null}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
              />
            </div>
            <Button type="submit" className="w-full">
              Send Reset Link
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
