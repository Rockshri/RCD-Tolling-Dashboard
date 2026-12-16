# syntax=docker/dockerfile:1.7
#
# Express API image for the RCD Toll Plaza Monitor.
# Two stages so the final image carries no dev dependencies and no TypeScript.
# Build context is the repo root (Toll_Dashboard/), so paths below are relative
# to that: server/..., docker/..., etc.

# ─── Stage 1: build ────────────────────────────────────────────────────────
FROM node:20-bullseye-slim AS build
WORKDIR /app

# Install dev + prod deps so tsc can run. Use npm ci so the lockfile is the
# source of truth. Separate COPY of the manifest files maximises the install
# layer cache — code edits don't bust it.
COPY server/package.json server/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY server/tsconfig.json ./tsconfig.json
COPY server/src ./src
RUN npm run build

# ─── Stage 2: runtime ──────────────────────────────────────────────────────
FROM node:20-bullseye-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    STORAGE_DIR=/srv/storage \
    NODE_OPTIONS=--enable-source-maps

# dumb-init gives us correct PID-1 signal forwarding so SIGTERM from Docker
# actually reaches node (plain `CMD node ...` makes node PID 1 and it does
# not handle default signals in a graceful-shutdown-friendly way).
# ca-certificates is needed for any TLS traffic the API might make
# (e.g. SMTP, future Sentry, future external LB to Postgres).
RUN apt-get update \
 && apt-get install --no-install-recommends -y dumb-init ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd -g 10001 app \
 && useradd  -u 10001 -g app -s /usr/sbin/nologin -m app \
 && mkdir -p /srv/storage \
 && chown -R app:app /srv/storage /app

# Production deps only. Native modules (@node-rs/argon2) have prebuilt
# linux-x64 binaries for glibc, which is why this image is bullseye-slim
# and not alpine.
COPY --chown=app:app server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
 && npm cache clean --force

COPY --from=build --chown=app:app /app/dist ./dist
COPY --chown=app:app server/drizzle ./drizzle
# Tesseract.js reads the English language file from the current working dir
# on first OCR call. Keep it at /app/eng.traineddata so no network fetch is
# needed at runtime.
COPY --chown=app:app server/eng.traineddata ./eng.traineddata

USER app
EXPOSE 3000

# Container-side healthcheck: the app's own /api/healthz. Separate from the
# Compose healthcheck but either can gate `depends_on: service_healthy`.
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/index.js"]
