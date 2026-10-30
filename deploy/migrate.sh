#!/bin/bash
# migrate.sh — Apply database migrations and create base data
# Run ONCE on first deployment, then after every update.
# Safe to run multiple times — migrations and seed are idempotent.

set -e

if [ ! -f ".env" ]; then
  echo "ERROR: .env file not found. Copy .env.production.example to .env and fill it in."
  exit 1
fi

echo "[migrate] Applying database migrations ..."
npx tsx scripts/migrate.ts

echo "[migrate] Ensuring base data exists ..."
npx tsx scripts/seed.ts

echo "[migrate] Done."
