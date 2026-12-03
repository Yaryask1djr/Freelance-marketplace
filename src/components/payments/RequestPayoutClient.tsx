"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/FormControls";

export function RequestPayoutClient({ availableMinor }: { availableMinor: number }) {
  const router = useRouter();
  const [amountMajor, setAmountMajor] = useState(
    availableMinor > 0 ? String(availableMinor / 100) : ""
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRequest() {
    setError(null);
    setLoading(true);
    const res = await fetch("/api/payments/payout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amountMinor: Math.round(Number(amountMajor) * 100) }),
    });
    const json = await res.json();
    setLoading(false);
    if (!json.ok) {
      setError(json.error?.message || "Payout failed.");
    } else {
      router.refresh();
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          type="number"
          min={1}
          value={amountMajor}
          onChange={(e) => setAmountMajor(e.target.value)}
          placeholder="Amount (NGN)"
          disabled={availableMinor <= 0}
        />
        <Button
          size="sm"
          onClick={handleRequest}
          disabled={loading || availableMinor <= 0}
        >
          {loading ? "Processing..." : "Simulate Payout"}
        </Button>
      </div>
      {error ? <p className="text-xs text-[#DC2626]">{error}</p> : null}
    </div>
  );
}
