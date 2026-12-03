import { DEFAULT_CURRENCY, PLATFORM_FEE_BPS } from "./constants";

/**
 * Computes platform fee and net freelancer amount in integer minor units.
 * Uses Math.round on integer basis points to avoid floating point drift.
 */
export function calculateFeeBreakdown(
  amountMinor: number,
  feeBps: number = PLATFORM_FEE_BPS
): {
  grossMinor: number;
  platformFeeMinor: number;
  netMinor: number;
} {
  if (!Number.isInteger(amountMinor) || amountMinor < 0) {
    throw new Error("amountMinor must be a non-negative integer");
  }
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 5000) {
    throw new Error("feeBps must be an integer between 0 and 5000");
  }
  const platformFeeMinor = Math.round((amountMinor * feeBps) / 10000);
  const netMinor = amountMinor - platformFeeMinor;
  return {
    grossMinor: amountMinor,
    platformFeeMinor,
    netMinor,
  };
}

/**
 * Formats integer minor units (e.g., kobo or cents) into a localized currency string.
 */
export function formatMoney(
  amountMinor: number | null | undefined,
  currency: string = DEFAULT_CURRENCY
): string {
  if (amountMinor === null || amountMinor === undefined) return "Negotiable";
  const major = amountMinor / 100;
  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency,
      maximumFractionDigits: major % 1 === 0 ? 0 : 2,
    }).format(major);
  } catch {
    return `${currency} ${major.toFixed(2)}`;
  }
}

export function formatBudgetRange(
  minMinor: number | null | undefined,
  maxMinor: number | null | undefined,
  currency: string = DEFAULT_CURRENCY,
  budgetType: string = "FIXED"
): string {
  const suffix = budgetType === "HOURLY" ? "/hr" : "";
  if (minMinor && maxMinor && minMinor !== maxMinor) {
    return `${formatMoney(minMinor, currency)} – ${formatMoney(maxMinor, currency)}${suffix}`;
  }
  if (maxMinor) {
    return `${formatMoney(maxMinor, currency)}${suffix}`;
  }
  if (minMinor) {
    return `From ${formatMoney(minMinor, currency)}${suffix}`;
  }
  return "Budget negotiable";
}

export function toMinorUnits(majorAmount: number): number {
  return Math.round(majorAmount * 100);
}
