FROM node:22-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
ARG PRISMA_SCHEMA=prisma/schema.postgresql.prisma
ENV DATABASE_URL="postgresql://postgres:postgres@localhost:5432/freelance_marketplace"
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate --schema "${PRISMA_SCHEMA}"
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/socket ./socket
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/src ./src
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/tsconfig.json ./tsconfig.json

RUN mkdir -p /app/storage/uploads && chown -R nextjs:nodejs /app/prisma /app/storage

USER nextjs
EXPOSE 3000 4000
CMD ["npm", "start"]
