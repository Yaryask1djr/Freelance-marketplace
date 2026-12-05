import { describe, expect, it } from "vitest";
import {
  calculateFeeBreakdown,
  formatBudgetRange,
  formatMoney,
  toMinorUnits,
} from "@/lib/money";
import {
  createSignedFileUrl,
  readStoredFile,
  saveValidatedUpload,
  verifySignedFileToken,
} from "@/lib/storage";
import { isSafeHttpUrl } from "@/lib/utils";
import { clearRateLimitBuckets, enforceRateLimit } from "@/lib/rate-limit";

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

describe("URL & storage security helpers", () => {
  it("accepts only http/https URLs and rejects javascript:/data: payloads", () => {
    expect(isSafeHttpUrl("https://example.com/work")).toBe(true);
    expect(isSafeHttpUrl("http://localhost:3000")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeHttpUrl("")).toBe(false);
  });

  it("verifies valid signed URLs and rejects tampered tokens", () => {
    const url = createSignedFileUrl("deliverable-test.pdf", 120);
    const parsed = new URL(`http://localhost${url}`);
    const exp = parsed.searchParams.get("exp");
    const sig = parsed.searchParams.get("sig");

    expect(verifySignedFileToken("deliverable-test.pdf", exp, sig)).toBe(true);
    expect(verifySignedFileToken("other-file.pdf", exp, sig)).toBe(false);
    expect(verifySignedFileToken("deliverable-test.pdf", "100", sig)).toBe(false);
  });

  it("rejects spoofed PNG magic bytes and maps missing files to NOT_FOUND", async () => {
    await expect(
      saveValidatedUpload({
        fileName: "evil.png",
        mimeType: "image/png",
        buffer: Buffer.from("<script>alert(1)</script>"),
        scope: "portfolio",
      })
    ).rejects.toThrow(/signature/i);

    await expect(readStoredFile("nonexistent-file-123.pdf")).rejects.toThrow(
      /not found/i
    );
  });

  it("enforces rate limit windows cleanly", () => {
    clearRateLimitBuckets();
    enforceRateLimit("audit-rl-test", 2, 10_000);
    enforceRateLimit("audit-rl-test", 2, 10_000);
    expect(() => enforceRateLimit("audit-rl-test", 2, 10_000)).toThrow(
      /Too many requests/i
    );
  });
});
