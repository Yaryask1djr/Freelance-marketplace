export const USER_ROLES = ["CLIENT", "FREELANCER", "SUPPORT", "ADMIN"] as const;
export type UserRoleType = (typeof USER_ROLES)[number];

export const SELF_REGISTER_ROLES = ["CLIENT", "FREELANCER"] as const;
export type SelfRegisterRoleType = (typeof SELF_REGISTER_ROLES)[number];

export const USER_STATUSES = ["ACTIVE", "SUSPENDED", "PENDING_VERIFICATION"] as const;
export type UserStatusType = (typeof USER_STATUSES)[number];

export const PROJECT_STATUSES = [
  "DRAFT",
  "PUBLISHED",
  "PAUSED",
  "IN_PROGRESS",
  "COMPLETED",
  "CLOSED",
] as const;
export type ProjectStatusType = (typeof PROJECT_STATUSES)[number];

export const BUDGET_TYPES = ["FIXED", "HOURLY"] as const;
export type BudgetType = (typeof BUDGET_TYPES)[number];

export const EXPERIENCE_LEVELS = ["ENTRY", "INTERMEDIATE", "EXPERT"] as const;
export type ExperienceLevelType = (typeof EXPERIENCE_LEVELS)[number];

export const AVAILABILITY_STATES = ["AVAILABLE", "LIMITED", "UNAVAILABLE"] as const;
export type AvailabilityType = (typeof AVAILABILITY_STATES)[number];

export const PROPOSAL_STATUSES = [
  "SUBMITTED",
  "VIEWED",
  "SHORTLISTED",
  "ACCEPTED",
  "REJECTED",
  "WITHDRAWN",
] as const;
export type ProposalStatusType = (typeof PROPOSAL_STATUSES)[number];

export const CONTRACT_STATUSES = ["ACTIVE", "COMPLETED", "CANCELLED", "DISPUTED"] as const;
export type ContractStatusType = (typeof CONTRACT_STATUSES)[number];

export const MILESTONE_STATUSES = [
  "PENDING",
  "FUNDED",
  "IN_PROGRESS",
  "SUBMITTED",
  "REVISION_REQUESTED",
  "APPROVED",
  "RELEASED",
  "DISPUTED",
  "CANCELLED",
] as const;
export type MilestoneStatusType = (typeof MILESTONE_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "CREATED",
  "PENDING_PROVIDER_CONFIRMATION",
  "SUCCEEDED",
  "FAILED",
  "FUNDS_RECORDED",
  "ELIGIBLE_FOR_RELEASE",
  "TRANSFER_PENDING",
  "TRANSFERRED",
  "TRANSFER_FAILED",
  "REFUND_PENDING",
  "REFUNDED",
  "DISPUTED",
  "REVERSED",
] as const;
export type PaymentStatusType = (typeof PAYMENT_STATUSES)[number];

export const LEDGER_ACCOUNT_TYPES = [
  "USER_AVAILABLE",
  "USER_PENDING",
  "PLATFORM_HOLDING",
  "PLATFORM_FEES",
  "PROVIDER_CLEARING",
] as const;
export type LedgerAccountType = (typeof LEDGER_ACCOUNT_TYPES)[number];

export const DISPUTE_STATUSES = [
  "OPEN",
  "UNDER_REVIEW",
  "RESOLVED_CLIENT",
  "RESOLVED_FREELANCER",
  "RESOLVED_SPLIT",
  "CLOSED",
] as const;
export type DisputeStatusType = (typeof DISPUTE_STATUSES)[number];

export const REPORT_STATUSES = ["OPEN", "REVIEWING", "ACTIONED", "DISMISSED"] as const;
export type ReportStatusType = (typeof REPORT_STATUSES)[number];

export const REPORT_TARGETS = ["USER", "PROJECT", "MESSAGE", "PORTFOLIO"] as const;
export type ReportTargetType = (typeof REPORT_TARGETS)[number];

export const DEFAULT_CURRENCY = "NGN";
export const SUPPORTED_CURRENCIES = ["NGN", "USD", "GBP", "EUR"] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const PLATFORM_FEE_BPS = Number(process.env.PLATFORM_FEE_BPS ?? "1000"); // 10%
export const FEE_POLICY_VERSION = "v1-10pct";
