#!/usr/bin/env bash
# Rolling deploy for the single-host compose setup. Copy this file to
# /opt/rcd/deploy.sh on the server once and run it on every push.
#
# Usage on the server:
#   cd /opt/rcd
#   IMAGE_TAG="$(git -C /opt/rcd/repo rev-parse --short HEAD)" ./deploy.sh
# Or, during the pre-registry phase, just call it with any label:
#   IMAGE_TAG=dev ./deploy.sh
#
# Steps:
#   1. Build the three images from the current source. (Pre-Phase-7, before
#      a registry exists.)
#   2. Apply migrations as the `migrator` role via the `migrate` profile.
#   3. Rolling-restart api1 then api2, waiting for the health check to
#      report `healthy` before moving on. If either stalls for >60 s the
#      script aborts WITHOUT touching the second instance.
#   4. Recreate the web container (bakes in the new SPA + nginx.conf).
#   5. `nginx -t` the running config as a final sanity check.
#   6. Record the current tag in .current_tag for future rollback once a
#      registry-based flow replaces step 1.

set -euo pipefail

: "${IMAGE_TAG:?IMAGE_TAG is required (e.g. a git SHA)}"
export IMAGE_TAG

PREV_TAG="$(cat .current_tag 2>/dev/null || true)"

echo "==> Deploying IMAGE_TAG=${IMAGE_TAG} (previous: ${PREV_TAG:-none})"

# ── 1. Build ─────────────────────────────────────────────────────────────
# Phase 7 will replace this with `docker compose pull` once CI publishes to
# a registry. Building locally keeps the deploy self-contained for now.
docker compose build

# ── 2. Migrate ──────────────────────────────────────────────────────────
# Runs with the `migrator` role (DDL rights). Idempotent: Drizzle skips
# migrations already present in the journal.
docker compose --profile tools run --rm migrate

# ── 3. Rolling restart of the two API instances ─────────────────────────
for svc in api1 api2; do
  echo "==> Recreating ${svc}"
  docker compose up -d --no-deps "$svc"

  # Wait up to 60 s for the container to report healthy.
  cid="$(docker compose ps -q "$svc")"
  if [ -z "$cid" ]; then
    echo "Could not find a container id for ${svc}"; exit 1
  fi

  for i in $(seq 1 30); do
    status="$(docker inspect -f '{{.State.Health.Status}}' "$cid" 2>/dev/null || echo unknown)"
    case "$status" in
      healthy) echo "${svc} healthy after ${i} probe(s)"; break ;;
      unhealthy)
        echo "${svc} reported unhealthy; aborting deploy"
        [ -n "$PREV_TAG" ] && echo "To roll back, redeploy with IMAGE_TAG=${PREV_TAG}"
        exit 1
        ;;
    esac
    if [ "$i" = 30 ]; then
      echo "${svc} did not become healthy within 60 s; aborting"
      [ -n "$PREV_TAG" ] && echo "To roll back, redeploy with IMAGE_TAG=${PREV_TAG}"
      exit 1
    fi
    sleep 2
  done
done

# ── 4. Web (Nginx + SPA) ────────────────────────────────────────────────
echo "==> Recreating web"
docker compose up -d --no-deps web

# ── 5. Sanity-check the running Nginx config ────────────────────────────
# The config is baked into the image, but running `nginx -t` inside the
# fresh container catches any mismatch before we call it done.
docker compose exec -T web nginx -t

# ── 6. Record tag ───────────────────────────────────────────────────────
echo "$IMAGE_TAG" > .current_tag
echo "==> Deploy complete: IMAGE_TAG=${IMAGE_TAG}"
