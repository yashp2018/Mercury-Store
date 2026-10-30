#!/bin/bash
# start-worker.sh — Start the Mercury Alliance background worker
# Run from the deploy/ directory after setting up .env
# Keep exactly ONE worker running at all times.

set -e

if [ ! -f ".env" ]; then
  echo "ERROR: .env file not found. Copy .env.production.example to .env and fill it in."
  exit 1
fi

export NODE_ENV=production

echo "[worker] Starting Mercury Alliance background worker ..."
npx tsx worker/index.ts
