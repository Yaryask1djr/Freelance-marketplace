import crypto from "crypto";
import { AppError } from "@/lib/errors";

export interface CheckoutSessionInput {
  paymentId: string;
  amountMinor: number;
  currency: string;
  customerEmail: string;
  description: string;
}

export interface CheckoutSessionOutput {
  provider: string;
  providerRef: string;
  checkoutUrl: string;
}

export interface VerifiedWebhookEvent {
  providerEventId: string;
  eventType: "payment.succeeded" | "payment.failed" | "payment.refunded";
  providerRef: string;
  amountMinor: number;
  currency: string;
  rawPayload: string;
}

export interface PaymentProvider {
  readonly name: string;
  createCheckoutSession(input: CheckoutSessionInput): Promise<CheckoutSessionOutput>;
  verifyWebhook(rawBody: string, signatureHeader: string | null): VerifiedWebhookEvent;
  initiateTransfer(params: {
    paymentId: string;
    amountMinor: number;
    currency: string;
    recipientUserId: string;
  }): Promise<{ transferRef: string; status: "TRANSFERRED" | "TRANSFER_PENDING" }>;
}

function getWebhookSecret(): string {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (secret && secret.length >= 12) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("PAYMENT_WEBHOOK_SECRET is required in production.");
  }
  return "whsec_local_dev_mock_secret";
}

export function signMockWebhookPayload(rawBody: string): string {
  return crypto
    .createHmac("sha256", getWebhookSecret())
    .update(rawBody)
    .digest("hex");
}

export class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock";

  async createCheckoutSession(
    input: CheckoutSessionInput
  ): Promise<CheckoutSessionOutput> {
    if (process.env.NODE_ENV === "production" && process.env.PAYMENT_MODE === "mock") {
      throw new AppError(
        "FORBIDDEN",
        "Mock payment provider cannot be used in production."
      );
    }

    const providerRef = `mock_pay_${input.paymentId}`;
    return {
      provider: this.name,
      providerRef,
      checkoutUrl: `/payments/mock-checkout?paymentId=${encodeURIComponent(
        input.paymentId
      )}&ref=${encodeURIComponent(providerRef)}`,
    };
  }

  verifyWebhook(rawBody: string, signatureHeader: string | null): VerifiedWebhookEvent {
    if (!signatureHeader) {
      throw new AppError("FORBIDDEN", "Missing webhook signature header.");
    }

    const expected = signMockWebhookPayload(rawBody);
    const sigBuf = Buffer.from(signatureHeader);
    const expBuf = Buffer.from(expected);

    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      throw new AppError("FORBIDDEN", "Invalid webhook signature.");
    }

    let parsed: {
      eventId?: string;
      eventType?: string;
      providerRef?: string;
      amountMinor?: number;
      currency?: string;
    };
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      throw new AppError("VALIDATION_ERROR", "Malformed webhook JSON body.");
    }

    if (
      !parsed.eventId ||
      !parsed.eventType ||
      !parsed.providerRef ||
      typeof parsed.amountMinor !== "number" ||
      !parsed.currency
    ) {
      throw new AppError("VALIDATION_ERROR", "Incomplete webhook payload.");
    }

    if (
      parsed.eventType !== "payment.succeeded" &&
      parsed.eventType !== "payment.failed" &&
      parsed.eventType !== "payment.refunded"
    ) {
      throw new AppError("VALIDATION_ERROR", `Unsupported event type: ${parsed.eventType}`);
    }

    return {
      providerEventId: parsed.eventId,
      eventType: parsed.eventType,
      providerRef: parsed.providerRef,
      amountMinor: parsed.amountMinor,
      currency: parsed.currency,
      rawPayload: rawBody,
    };
  }

  async initiateTransfer(params: {
    paymentId: string;
    amountMinor: number;
    currency: string;
    recipientUserId: string;
  }) {
    return {
      transferRef: `mock_tr_${params.paymentId}_${Date.now()}`,
      status: "TRANSFERRED" as const,
    };
  }
}

export function getPaymentProvider(): PaymentProvider {
  const mode = process.env.PAYMENT_MODE ?? "mock";
  if (mode === "mock") {
    if (process.env.NODE_ENV === "production") {
      throw new AppError(
        "INTERNAL_ERROR",
        "Simulated payment mode is disabled in production."
      );
    }
    return new MockPaymentProvider();
  }
  throw new AppError(
    "INTERNAL_ERROR",
    `Payment provider mode '${mode}' is not yet configured.`
  );
}
