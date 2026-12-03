# Freelance Marketplace MVP

A full-stack, multi-role freelance marketplace built with **Next.js App Router**, **TypeScript**, **Prisma**, **Auth.js (NextAuth)**, **Tailwind CSS**, and **Socket.IO**.

## Architecture Overview
- **Modular Monolith**: Domain modules in `src/modules/*` enforce business rules, permissions, and transactional boundaries.
- **Database**: Configured for local SQLite prototyping (`prisma/dev.db`) with PostgreSQL-ready schema patterns and `docker-compose.yml` for Postgres + Redis.
- **Payments & Ledger**: Simulated mock payment adapter (`PAYMENT_MODE=mock`) with idempotent webhook processing, signature verification, and append-only balanced ledger postings.
- **Real-time Messaging**: Persisted conversations & messages with a standalone Socket.IO service (`socket/server.ts`) and HTTP fallback.

## Quick Start
1. Copy `.env.example` to `.env` (already pre-configured for local SQLite development).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Push database schema & seed sample data:
   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```
4. Start the Next.js development server:
   ```bash
   npm run dev
   ```
5. (Optional) Start the standalone Socket.IO server in a second terminal:
   ```bash
   npm run dev:socket
   ```

## Demo Accounts (Seeded)
- **Client**: `client@marketplace.test` / `Password123!`
- **Freelancer**: `freelancer@marketplace.test` / `Password123!`
- **Dual-Role (Client & Freelancer)**: `dual@marketplace.test` / `Password123!`
- **Support Officer**: `support@marketplace.test` / `Password123!`
- **Administrator**: `admin@marketplace.test` / `Password123!`

## Verification Commands
```bash
npm run typecheck
npm run lint
npm test
npm run build
```
