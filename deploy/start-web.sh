#!/bin/bash
# start-web.sh — Start the Mercury Alliance Next.js production server
# Run from the deploy/ directory after setting up .env

set -e

if [ ! -f ".env" ]; then
  echo "ERROR: .env file not found. Copy .env.production.example to .env and fill it in."
  exit 1
fi

export NODE_ENV=production
export PORT=${PORT:-3000}
export HOSTNAME=${HOSTNAME:-0.0.0.0}

echo "[web] Starting Mercury Alliance on port $PORT ..."
node standalone/server.js
