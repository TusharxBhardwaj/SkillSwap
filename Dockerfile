# Multi-stage production Dockerfile for @skillswap/api
FROM node:20-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json

RUN npm ci

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api

RUN npm --workspace=packages/shared run build && \
    npm --workspace=apps/api run build

FROM node:20-slim AS runner

LABEL org.opencontainers.image.title="SkillSwap API" \
      org.opencontainers.image.description="SkillSwap – Peer Learning Redefined backend service" \
      org.opencontainers.image.vendor="SkillSwap" \
      org.opencontainers.image.authors="Tushar Bhardwaj <bhardwajtusharbworks@gmail.com>" \
      org.opencontainers.image.url="https://www.linkedin.com/in/tushar-bhardwaj-55a240318"

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json

RUN npm ci --omit=dev --workspace=packages/shared --workspace=apps/api && \
    npm cache clean --force

COPY --from=builder /app/packages/shared/dist packages/shared/dist
COPY --from=builder /app/apps/api/dist apps/api/dist
COPY --from=builder /app/apps/api/src/db/migrations apps/api/src/db/migrations

RUN mkdir -p /app/uploads && chown -R node:node /app

USER node

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/api/dist/server.js"]
