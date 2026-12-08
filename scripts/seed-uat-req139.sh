#!/usr/bin/env bash
# Runs scripts/seed-uat-req139.ts against the UAT database through a temporary
# `kubectl port-forward` to shared-mongo (the route LOCAL-UAT-DEPLOYMENT.md
# documents). Usage: scripts/seed-uat-req139.sh [--reset|--check]
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${UAT_MONGO_PORT:-27020}"
kubectl port-forward svc/shared-mongo "${PORT}:27017" -n apps >/dev/null 2>&1 &
PF=$!
trap 'kill "$PF" 2>/dev/null || true' EXIT
for _ in $(seq 1 20); do (echo >"/dev/tcp/127.0.0.1/${PORT}") 2>/dev/null && break; sleep 0.5; done
UAT_MONGO_PORT="$PORT" npx tsx scripts/seed-uat-req139.ts --confirm-uat "$@"
