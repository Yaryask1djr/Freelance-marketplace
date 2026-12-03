# Architecture & MVP Decision Log

This document records baseline engineering decisions for the Freelance Marketplace MVP (Step 1 of the implementation plan).

## 1. MVP Scope & Hiring Rules
- **Project Types**: Supports both `FIXED` and `HOURLY` budget structures (`budgetType`), with `budgetMin` and `budgetMax` stored in minor integer units (e.g., kobo/cents).
- **Single-Hire Enforcement**: Each `PUBLISHED` project accepts at most one accepted proposal (`Contract.projectId` unique constraint + transactional `Project.status` guard to `IN_PROGRESS`), preventing race-condition double-hiring.
- **Multi-Role Accounts**: One `User` account can hold `CLIENT`, `FREELANCER`, `SUPPORT`, and `ADMIN` role assignments via `UserRole`, plus both `ClientProfile` and `FreelancerProfile`. Self-service registration only allows `CLIENT` and/or `FREELANCER`; `SUPPORT` and `ADMIN` roles can only be assigned by an existing administrator.
- **Default Currency**: `NGN` (with multi-currency code field `currency` stored on every monetary entity and integer minor units used throughout).

## 2. Database Prototyping & PostgreSQL Transition
- **Local Prototyping**: SQLite (`prisma/dev.db`) is used initially per environment selection because Docker/PostgreSQL is not installed locally.
- **PostgreSQL Compatibility**: State fields use controlled `String` columns backed by TypeScript/Zod enums in `src/lib/constants.ts`, avoiding SQLite connector limitations while keeping a 1:1 migration path to PostgreSQL.
- **Money & Timestamps**: All money is stored as integer minor units (`Int`), and all timestamps are stored in UTC (`DateTime`).

## 3. Payments & Ledger Integrity
- **Simulated Mode**: `PAYMENT_MODE=mock` provides a deterministic mock payment adapter and webhook simulator for development and automated tests. Production refuses `PAYMENT_MODE=mock`.
- **Idempotency**: `Payment.idempotencyKey` and `PaymentEvent.providerEventId` are unique-indexed to guarantee webhooks and checkout retries never double-credit.
- **Append-Only Ledger**: Balanced debit/credit `LedgerEntry` rows are created inside the same transaction as verified payment/release/refund transitions. Pending/held/disputed funds are strictly separated from withdrawable balances.

## 4. Real-Time Messaging & Outbox
- Messages are always persisted to the database before any Socket.IO broadcast or live update.
- `OutboxEvent` records are written inside domain transactions so notifications and email side effects are reliable and auditable.
