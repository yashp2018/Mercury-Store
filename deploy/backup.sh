#!/bin/sh
# Nightly PostgreSQL backup at 02:30 India time, keeping 30 days. Files land in ./backups on the server.
# Copy them off the server too (for example to S3 or Google Drive): a backup on the same disk is not enough.
set -e
mkdir -p /backups
while true; do
  now=$(date +%H%M)
  if [ "$now" = "0230" ]; then
    file="/backups/mercury-$(date +%Y%m%d-%H%M).sql.gz"
    pg_dump -h db -U mercury -d mercury --no-owner | gzip > "$file"
    echo "[backup] wrote $file"
    find /backups -name 'mercury-*.sql.gz' -mtime +30 -delete
    sleep 60
  fi
  sleep 30
done
