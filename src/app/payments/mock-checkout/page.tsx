"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";

function MockCheckoutInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paymentId = searchParams.get("paymentId") ?? "";
  const ref = searchParams.get("ref") ?? "";

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function completeMock(outcome: "SUCCEEDED" | "FAILED") {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/mock-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId, outcome }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error?.message || "Webhook simulation failed.");
        setLoading(false);
        return;
      }
      router.push(`/contracts/${json.data.contractId}`);
      router.refresh();
    } catch {
      setError("Network error completing simulated checkout.");
      setLoading(false);
    }
  }

  return (
    <Card className="border-amber-300">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-5 w-5 text-[#D97706]" />
        <Badge tone="warning">SIMULATED DEVELOPMENT PAYMENT</Badge>
      </div>
      <h1 className="mt-3 text-2xl font-bold text-[#172554]">
        Mock Provider Checkout
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        No real card or bank charge is made. Selecting an outcome signs a mock
        webhook payload with HMAC-SHA256 and dispatches it through the verified
        webhook pipeline and append-only ledger.
      </p>

      <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
        <p>
          <strong>Payment ID:</strong> {paymentId || "—"}
        </p>
        <p>
          <strong>Provider Reference:</strong> {ref || "—"}
        </p>
      </div>

      {error ? <p className="mt-3 text-sm text-[#DC2626]">{error}</p> : null}

      <div className="mt-6 flex flex-wrap gap-3">
        <Button
          onClick={() => completeMock("SUCCEEDED")}
          disabled={loading || !paymentId}
        >
          <CheckCircle2 className="h-4 w-4" />
          Simulate Payment Succeeded
        </Button>
        <Button
          variant="danger"
          onClick={() => completeMock("FAILED")}
          disabled={loading || !paymentId}
        >
          <XCircle className="h-4 w-4" />
          Simulate Payment Failed
        </Button>
      </div>
    </Card>
  );
}

export default function MockCheckoutPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <Suspense fallback={<Card>Loading checkout...</Card>}>
        <MockCheckoutInner />
      </Suspense>
    </div>
  );
}
