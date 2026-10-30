# Mercury Alliance — Production Deployment Guide

Target domain: **https://store.mercurytech.com**

---

## Deployment Folder Structure

```
deploy/
├── standalone/                  ← Next.js standalone server (self-contained)
│   ├── server.js                ← Entry point: node standalone/server.js
│   ├── .next/
│   │   ├── server/              ← Compiled route handlers and RSC chunks
│   │   └── static/              ← CSS, JS, fonts (served at /_next/static/)
│   ├── public/                  ← Static assets (images, brand, sw.js)
│   ├── node_modules/            ← Minimal runtime dependencies only
│   └── package.json
├── src/                         ← Source files (required by worker + scripts at runtime)
├── worker/
│   └── index.ts                 ← Background worker entry point
├── scripts/
│   ├── migrate.ts               ← Applies Drizzle migrations
│   ├── seed.ts                  ← Creates base data (admin, product, terms)
│   └── env.ts                   ← Loads .env for CLI scripts
├── drizzle/                     ← SQL migration files
│   ├── 0000_init.sql
│   ├── 0001_sms_templates.sql
│   └── 0002_review_fixes.sql
├── package.json                 ← Full dependency manifest
├── package-lock.json            ← Exact dependency lock
├── next.config.ts
├── tsconfig.json
├── drizzle.config.ts
├── Dockerfile                   ← For Docker-based deployment
├── docker-compose.yml           ← Full production stack (recommended)
├── docker-entrypoint.sh
├── Caddyfile                    ← Caddy reverse proxy config (HTTPS)
├── backup.sh                    ← Nightly PostgreSQL backup script
├── start-web.sh                 ← Start Next.js server (non-Docker)
├── start-worker.sh              ← Start background worker (non-Docker)
├── migrate.sh                   ← Run migrations + seed (non-Docker)
├── .env.production.example      ← Environment variable template
└── DEPLOYMENT-README.md         ← This file
```

---

## Requirements

| Requirement | Version |
|---|---|
| Node.js | **22** (minimum 20.9) |
| PostgreSQL | **16** |
| npm | 10+ |
| OS | Linux (Ubuntu 24.04 recommended) |
| RAM | 2 GB minimum, 4 GB recommended |
| CPU | 2 vCPU recommended |
| Disk | 20 GB minimum |

> **cPanel shared hosting is NOT supported.** This application requires a persistent
> Node.js server process and a PostgreSQL database. Use a VPS, cloud VM, or a
> Node.js-capable PaaS (Railway, Render, DigitalOcean App Platform).

---

## Option A — Docker Deployment (Recommended)

The fastest and most reliable path. Requires Docker + Docker Compose on the server.

### 1. Upload files

Upload the entire `deploy/` folder to your server (e.g. `/home/mercury/app/`).

### 2. Configure environment

```bash
cd /home/mercury/app
cp .env.production.example .env
nano .env          # fill in every REQUIRED value
```

Minimum required values:

```bash
DATABASE_URL=postgres://mercury:<password>@db:5432/mercury   # set by docker-compose automatically
APP_URL=https://store.mercurytech.com
DATA_ENCRYPTION_KEY=<32 random bytes, base64>
OTP_PEPPER=<long random hex>
NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=<32 random bytes, base64>
DEMO_MODE=false
ADMIN_EMAIL=admin@mercurytech.com
ADMIN_PASSWORD=<strong password>
POSTGRES_PASSWORD=<strong db password>
DOMAIN=store.mercurytech.com
```

Generate random secrets:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

### 3. Point your domain

Add an **A record** for `store.mercurytech.com` pointing to your server's IP address.
Wait for DNS to propagate before starting (Caddy needs to obtain an SSL certificate).

### 4. Start the stack

```bash
docker compose up -d --build
docker compose logs -f web worker
```

This starts:
- `db` — PostgreSQL 16
- `web` — Next.js server on port 3000 (runs migrations automatically on start)
- `worker` — Background worker (placements, closings, payouts, SMS)
- `caddy` — Reverse proxy with automatic HTTPS (Let's Encrypt)
- `backup` — Nightly database backup at 02:30 IST

### 5. Verify

```bash
curl https://store.mercurytech.com/api/health
# Expected: {"status":"ok","db":"up","workerAgeSec":<number>}
```

Open `https://store.mercurytech.com/admin/login` and sign in.

---

## Option B — VPS / Bare Metal (Without Docker)

Use this if Docker is not available.

### 1. Install prerequisites

```bash
# Node.js 22
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs

# PostgreSQL 16
sudo apt-get install -y postgresql-16

# PM2 (process manager)
npm install -g pm2
```

### 2. Create the database

```bash
sudo -u postgres psql
CREATE USER mercury WITH PASSWORD '<strong_password>';
CREATE DATABASE mercury OWNER mercury;
\q
```

### 3. Upload and configure

```bash
# Upload deploy/ to /home/mercury/app/
cd /home/mercury/app
cp .env.production.example .env
nano .env    # fill in DATABASE_URL and all REQUIRED values
```

### 4. Install dependencies

```bash
npm ci --omit=dev
```

### 5. Run migrations

```bash
bash migrate.sh
# or manually:
npx tsx scripts/migrate.ts
npx tsx scripts/seed.ts
```

### 6. Start the web server

```bash
pm2 start "node standalone/server.js" --name mercury-web
pm2 save
pm2 startup    # follow the printed command to auto-start on reboot
```

### 7. Start the worker

```bash
pm2 start "npx tsx worker/index.ts" --name mercury-worker
pm2 save
```

### 8. Configure nginx reverse proxy

```nginx
server {
    listen 80;
    server_name store.mercurytech.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name store.mercurytech.com;

    ssl_certificate     /etc/letsencrypt/live/store.mercurytech.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/store.mercurytech.com/privkey.pem;

    client_max_body_size 25m;

    location / {
        proxy_pass         http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header   Upgrade $http_upgrade;
        proxy_set_header   Connection 'upgrade';
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Get SSL certificate:
```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d store.mercurytech.com
```

---

## Option C — cPanel Node.js Hosting (VPS cPanel only)

> Only works on **cPanel VPS** plans with Node.js App support — NOT shared hosting.

1. In cPanel → **Setup Node.js App**:
   - Node.js version: **22**
   - Application mode: **Production**
   - Application root: `/home/<user>/mercury`
   - Application URL: `store.mercurytech.com`
   - Application startup file: `standalone/server.js`

2. Upload all files via File Manager or FTP.

3. In the Node.js App panel, set environment variables (or create `.env`).

4. Run migrations via cPanel Terminal:
   ```bash
   cd ~/mercury
   npx tsx scripts/migrate.ts
   npx tsx scripts/seed.ts
   ```

5. Start the app from the Node.js App panel.

6. For the **worker**, create a separate Node.js App pointing to a wrapper script,
   or use a cron job (less reliable — the worker should run continuously):
   ```bash
   # cPanel Cron — every minute (fallback only, not recommended)
   * * * * * cd ~/mercury && node -e "require('./worker/index.ts')" >> ~/logs/worker.log 2>&1
   ```

---

## Environment Variables Reference

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `APP_URL` | ✅ | Public URL, e.g. `https://store.mercurytech.com` |
| `DATA_ENCRYPTION_KEY` | ✅ | 32 bytes base64 — encrypts KYC data. Never change after data exists. |
| `OTP_PEPPER` | ✅ | Random hex — mixed into OTP hashes |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | ✅ | 32 bytes base64 — Server Actions security |
| `DEMO_MODE` | ✅ | Must be `false` in production |
| `ADMIN_EMAIL` | ✅ | First super admin email |
| `ADMIN_PASSWORD` | ✅ | First super admin password |
| `RAZORPAY_KEY_ID` | ✅ | Razorpay live key |
| `RAZORPAY_KEY_SECRET` | ✅ | Razorpay live secret |
| `RAZORPAY_WEBHOOK_SECRET` | ✅ | Razorpay webhook verification secret |
| `SMS_PROVIDER` | ✅ | `msg91` for production |
| `MSG91_AUTH_KEY` | ✅ | MSG91 authentication key |
| `MSG91_TEMPLATES` | ✅ | JSON map of message type → template ID |
| `STORAGE_DRIVER` | — | `local` or `s3` (s3 recommended) |
| `S3_BUCKET` | if s3 | S3 bucket name |
| `S3_ACCESS_KEY_ID` | if s3 | AWS access key |
| `S3_SECRET_ACCESS_KEY` | if s3 | AWS secret key |
| `PENNY_DROP_PROVIDER` | — | `razorpay` or `manual` |
| `RAZORPAYX_ACCOUNT_NUMBER` | if razorpay | RazorpayX account number |
| `WORKER_TICK_MS` | — | Worker interval in ms (default: 60000) |
| `PORT` | — | HTTP port (default: 3000) |
| `TZ` | — | Set to `Asia/Kolkata` |

---

## Database Setup

### Connection string format
```
postgres://<user>:<password>@<host>:<port>/<database>
```

### Run migrations (idempotent — safe to repeat)
```bash
npx tsx scripts/migrate.ts
```

### Seed base data (idempotent — safe to repeat)
```bash
npx tsx scripts/seed.ts
```
Creates: company root member, first admin account, DLX product, terms v1, CMS pages.

### Verify connectivity
```bash
node -e "
const { Pool } = require('pg');
const p = new Pool({ connectionString: process.env.DATABASE_URL });
p.query('SELECT NOW()').then(r => { console.log('DB OK:', r.rows[0].now); p.end(); });
"
```

### Migration files location
```
drizzle/0000_init.sql
drizzle/0001_sms_templates.sql
drizzle/0002_review_fixes.sql
```

> **Never run `npm run db:seed-demo`** on the live server. It wipes the entire database.
> It will refuse to run unless `DEMO_MODE=true`, but do not set that in production.

---

## Razorpay Webhook Setup

After deployment, configure the webhook in Razorpay Dashboard:

1. Dashboard → Settings → Webhooks → Add new webhook
2. URL: `https://store.mercurytech.com/api/razorpay/webhook`
3. Events: `payment.captured`, `order.paid`
4. Secret: same value as `RAZORPAY_WEBHOOK_SECRET` in `.env`

---

## Production Startup Commands

### Web server
```bash
# Standalone (recommended)
node standalone/server.js

# With PM2
pm2 start "node standalone/server.js" --name mercury-web

# With Docker
docker compose up -d web
```

### Background worker (keep exactly ONE running)
```bash
# Direct
npx tsx worker/index.ts

# With PM2
pm2 start "npx tsx worker/index.ts" --name mercury-worker

# With Docker
docker compose up -d worker
```

### Health check
```bash
curl https://store.mercurytech.com/api/health
# {"status":"ok","db":"up","workerAgeSec":45}
# workerAgeSec > 300 means the worker has stopped — restart it immediately.
```

---

## Updating the Application

```bash
# Docker
git pull
docker compose up -d --build

# Non-Docker
git pull
npm ci --omit=dev
npm run build
npx tsx scripts/migrate.ts
pm2 restart mercury-web mercury-worker
```

---

## Backups

- Docker: the `backup` service writes compressed dumps to `./backups/` nightly at 02:30 IST, keeping 30 days.
- Non-Docker: set up a cron job:
  ```bash
  30 2 * * * pg_dump $DATABASE_URL | gzip > /backups/mercury-$(date +\%Y\%m\%d).sql.gz
  ```
- Copy backups off the server daily (rclone to S3 or Google Drive).
- If using `STORAGE_DRIVER=local`, also back up the `storage/` directory.

### Restore
```bash
gunzip -c backups/mercury-YYYYMMDD.sql.gz | psql $DATABASE_URL
```

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `/api/health` returns 500 | Database unreachable | Check `DATABASE_URL`, PostgreSQL running |
| `workerAgeSec` > 300 | Worker stopped | `pm2 restart mercury-worker` or `docker compose restart worker` |
| OTP not received | SMS not configured | Set `SMS_PROVIDER=msg91` and `MSG91_AUTH_KEY` |
| Payment not confirmed | Webhook not set up | Configure Razorpay webhook (see above) |
| KYC upload fails | Storage not configured | Set `STORAGE_DRIVER` and credentials |
| Server Actions error | Wrong encryption key | Ensure `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` is set and consistent |
| `encrypted fields unreadable` | `DATA_ENCRYPTION_KEY` changed | Restore original key — never change it after data exists |
| Build fails on server | Wrong Node version | Ensure Node.js 22 is installed |
| `DEMO_MODE` warning in admin | `DEMO_MODE=true` in production | Set `DEMO_MODE=false` in `.env` |

---

## Before Going Live Checklist

- [ ] `DEMO_MODE=false`
- [ ] All REQUIRED env vars set
- [ ] Domain A record pointing to server IP
- [ ] HTTPS working (`https://store.mercurytech.com`)
- [ ] `/api/health` returns `{"db":"up"}`
- [ ] Worker running (`workerAgeSec` < 300)
- [ ] Razorpay webhook configured
- [ ] MSG91 OTP template approved and configured
- [ ] Admin login works with 2FA
- [ ] Company details filled in Admin → Content
- [ ] TDS rates confirmed in Admin → Plan settings
- [ ] Test booking end-to-end with real ₹15,000 payment
- [ ] Test cancellation and refund within 7 days
- [ ] Backups configured and tested
- [ ] Legal review completed (see README.md)

---

*Generated for Mercury Alliance v1.0.0 — Node.js 22 + PostgreSQL 16*
