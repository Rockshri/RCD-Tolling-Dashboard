# syntax=docker/dockerfile:1.7
#
# Static SPA served by Nginx. Two stages: build the Vite bundle with Node 20,
# then copy the output + the Nginx config into a stable-alpine image. The
# Nginx config in this image is the Phase 1 baseline (HTTP-only, SPA fallback,
# /api reverse proxy to the two API instances). Phase 2 (CR §4) replaces the
# nginx.conf with the hardened version that adds TLS, HSTS, security headers,
# and per-route rate limits.

# ─── Stage 1: build the SPA ────────────────────────────────────────────────
FROM node:20-bullseye-slim AS build
WORKDIR /app

COPY client/package.json client/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY client/tsconfig.json ./tsconfig.json
COPY client/vite.config.ts ./vite.config.ts
COPY client/tailwind.config.js ./tailwind.config.js
COPY client/postcss.config.js ./postcss.config.js
COPY client/index.html ./index.html
COPY client/public ./public
COPY client/src ./src
RUN npm run build

# ─── Stage 2: Nginx ────────────────────────────────────────────────────────
FROM nginx:1.27-alpine AS runtime

# Remove the default welcome page and drop our hardened config + snippets in.
# The snippets directory holds security-headers.conf and proxy-api.conf
# referenced by `include` in nginx.conf.
RUN rm -rf /usr/share/nginx/html/* /etc/nginx/conf.d/*.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY deploy/nginx/nginx.conf /etc/nginx/nginx.conf
COPY deploy/nginx/snippets /etc/nginx/snippets

EXPOSE 80
# Nginx handles signals correctly; no dumb-init needed. `-g 'daemon off;'`
# keeps it in the foreground so Docker sees it as the main process.
CMD ["nginx", "-g", "daemon off;"]
