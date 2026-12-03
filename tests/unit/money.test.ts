import { describe, expect, it } from "vitest";
import {
  calculateFeeBreakdown,
  formatBudgetRange,
  formatMoney,
  toMinorUnits,
} from "@/lib/money";
import {
  createSignedFileUrl,
  verifySignedFileToken,
} from "@/lib/storage";

describe("money helpers", () => {
  it("calculates platform fee and net minor units accurately", () => {
    const res = calculateFeeBreakdown(100_000, 1000); // 10%
    expect(res).toEqual({
      grossMinor: 100_000,
      platformFeeMinor: 10_000,
      netMinor: 90_000,
    });
  });

  it("rejects negative or non-integer amounts", () => {
    expect(() => calculateFeeBreakdown(-100)).toThrow();
    expect(() => calculateFeeBreakdown(10.5)).toThrow();
  });

  it("formats currency and budget ranges cleanly", () => {
    expect(formatMoney(500000, "NGN")).toContain("5,000");
    expect(formatBudgetRange(100000, 200000, "NGN", "HOURLY")).toContain("/hr");
    expect(toMinorUnits(125.5)).toBe(12550);
  });
});

describe("signed storage URLs", () => {
  it("verifies valid signed URLs and rejects tampered tokens", () => {
    const url = createSignedFileUrl("deliverable-test.pdf", 120);
    const parsed = new URL(`http://localhost${url}`);
    const exp = parsed.searchParams.get("exp");
    const sig = parsed.searchParams.get("sig");

    expect(verifySignedFileToken("deliverable-test.pdf", exp, sig)).toBe(true);
    expect(verifySignedFileToken("other-file.pdf", exp, sig)).toBe(false);
    expect(verifySignedFileToken("deliverable-test.pdf", "100", sig)).toBe(false);
  });
});
