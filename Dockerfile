# syntax=docker/dockerfile:1

# =============================================================================
# AI Bomberman — Next.js 16 (standalone) + Prisma/SQLite
# Три этапа: deps (зависимости по bun.lock) → builder (сборка standalone) →
# runner (минимальный рантайм на Node 22). База SQLite с таблицей лидеров
# инициализируется на этапе сборки и кладётся в /app/db.
# Для сохранения данных между контейнерами монтируйте volume на /app/db.
# =============================================================================

# ---------------------------------------------------------------- 1. Зависимости
FROM node:22-alpine AS deps
# bun — для установки зависимостей строго по bun.lock
COPY --from=oven/bun:1-alpine /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# ---------------------------------------------------------------- 2. Сборка
FROM node:22-alpine AS builder
COPY --from=oven/bun:1-alpine /usr/local/bin/bun /usr/local/bin/bun
# openssl — для Prisma-движков на musl (alpine); libc6-compat — для SWC/Next.js
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Инициализируем SQLite (schema.prisma → db/custom.db) и генерируем Prisma-клиент
RUN mkdir -p db && DATABASE_URL="file:/app/db/custom.db" bun run db:push

# next build (output: "standalone") + скрипт сам копирует static/ и public/ в standalone
ENV NEXT_TELEMETRY_DISABLED=1
RUN bun run build

# ---------------------------------------------------------------- 3. Рантайм
FROM node:22-alpine AS runner
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATABASE_URL="file:/app/db/custom.db"

LABEL org.opencontainers.image.title="AI Bomberman" \
      org.opencontainers.image.description="Браузерная игра AI Bomberman (Next.js + Canvas + SQLite)"

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# standalone уже содержит server.js, node_modules, .next/static и public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
# Пустая база с таблицей лидеров (перезаписывается volume'ом, если он смонтирован)
COPY --from=builder --chown=nextjs:nodejs /app/db ./db

USER nextjs
EXPOSE 3000

CMD ["node", "server.js"]
