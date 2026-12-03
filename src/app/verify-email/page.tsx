"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [status, setStatus] = useState<"loading" | "success" | "error">(
    token ? "loading" : "error"
  );
  const [message, setMessage] = useState(
    token ? "Verifying your email address..." : "Missing verification token."
  );

  useEffect(() => {
    if (!token) return;

    let cancelled = false;
    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        if (json.ok) {
          setStatus("success");
          setMessage("Your email address has been verified.");
        } else {
          setStatus("error");
          setMessage(json.error?.message || "Verification failed.");
        }
      })
      .catch(() => {
        if (cancelled) return;
        setStatus("error");
        setMessage("Network error verifying email.");
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <Card>
      <h1 className="text-xl font-bold text-[#172554]">Email Verification</h1>
      <p
        className={`mt-3 text-sm ${
          status === "error"
            ? "text-[#DC2626]"
            : status === "success"
            ? "text-[#16A34A]"
            : "text-slate-600"
        }`}
      >
        {message}
      </p>
      <div className="mt-5">
        <Link href="/dashboard">
          <Button>Go to Workspace</Button>
        </Link>
      </div>
    </Card>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Suspense fallback={<Card>Loading...</Card>}>
        <VerifyEmailInner />
      </Suspense>
    </div>
  );
}
