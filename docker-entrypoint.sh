#!/bin/sh
# Applies database migrations (and the base data) before starting, when RUN_MIGRATIONS=true.
# Both steps are safe to repeat; only the web container needs them.
set -e

if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
  echo "[entrypoint] applying migrations"
  npm run --silent db:migrate
  echo "[entrypoint] making sure base data exists"
  npm run --silent db:seed
fi

exec "$@"
