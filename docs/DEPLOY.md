# Putting Mercury Alliance online

This guide sets up the whole system on one server with Docker: PostgreSQL, the website, the background worker, HTTPS and nightly backups. One server with 2 vCPU and 4 GB RAM is plenty for the first tens of thousands of members.

## 1. What you need

- A Linux server in India, for example AWS Lightsail or EC2 in Mumbai (`ap-south-1`), DigitalOcean Bangalore or Azure Central India. Ubuntu 24.04 with Docker and the Docker Compose plugin installed.
- A domain, for example `www.mercuryalliance.in`, with an **A record** pointing at the server's IP address.
- Ports 80 and 443 open to the internet. Keep 5432 (PostgreSQL) closed.
- Accounts you will connect:
  - **Razorpay** for online payments (KYC of your company completed, live keys).
  - **RazorpayX** (or another provider) for bank account verification by penny drop.
  - **MSG91** (or another SMS provider) with your company registered on a DLT portal and your SMS templates approved. See [SMS_TEMPLATES.md](SMS_TEMPLATES.md). OTP login does not work for real users without this.

## 2. Configure

```bash
git clone <your repository> mercury && cd mercury
cp .env.example .env
nano .env
```

Set at least:

| Variable | Value |
|---|---|
| `DOMAIN` | `www.mercuryalliance.in` (add this line; Caddy uses it for HTTPS) |
| `APP_URL` | `https://www.mercuryalliance.in` |
| `POSTGRES_PASSWORD` | a long random password (add this line) |
| `DATA_ENCRYPTION_KEY` | 32 random bytes, base64. **Store a copy offline.** Without it, encrypted Aadhaar and bank numbers cannot be read. |
| `OTP_PEPPER` | a long random string |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | 32 random bytes, base64 |
| `DEMO_MODE` | `false` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | the first Super Admin; change the password after the first login |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | from the Razorpay dashboard |
| `PENNY_DROP_PROVIDER`, `RAZORPAYX_ACCOUNT_NUMBER` | `razorpay` and your RazorpayX account number; leave empty to check bank accounts by hand during KYC review |
| `SMS_PROVIDER`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATES` | `msg91`, your key, and the template IDs |

Generate random values with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

`DATABASE_URL` and the storage folder are set by `docker-compose.yml`; you do not need to change them.

## 3. Start

```bash
docker compose up -d --build
docker compose logs -f web worker
```

The web container applies database migrations and creates the base data (company ID, first admin, the DLX at ₹1,35,000, terms, content pages) on every start; both steps are safe to repeat. Closings start from the day you first start the system.

Open `https://<your domain>/admin/login`, sign in, and set up the authenticator app when asked. Then check `https://<your domain>/api/health`: it should show `"db":"up"` and a small `workerAgeSec`.

## 4. Connect the outside services

**Razorpay webhook.** Dashboard → Settings → Webhooks → add `https://<your domain>/api/razorpay/webhook`, events `payment.captured` and `order.paid`, with the same secret as `RAZORPAY_WEBHOOK_SECRET`. The webhook confirms a payment even if the member closes the browser right after paying.

**SMS.** Register each message on DLT, create a matching MSG91 Flow template, and add its ID to `MSG91_TEMPLATES`. Start with `OTP` (needed for every login). Messages without a template are not sent and show as SKIPPED in Admin → Messages. After changing `.env`, run `docker compose up -d` again.

**Bank verification.** With `PENNY_DROP_PROVIDER=razorpay`, each new bank account gets a ₹1 test deposit and the name returned by the bank is compared with the member's name. Without it, the KYC reviewer sees the full account number next to the cheque or passbook photo and ticks a box to confirm they match before approving. Either way, payouts go only to verified accounts, and a changed account holds the next payout for 48 hours.

## 5. Before members join

Work through the **Before you launch** list on the admin dashboard:

- Company address, phone, email, CIN and GSTIN (Admin → Content). They appear in the footer, receipts and legal pages.
- Grievance officer name, email and phone, and the grievance page text.
- Your bank details for members who pay by transfer.
- TDS rates confirmed by your CA (Admin → Plan settings).
- Refund policy, privacy policy, FAQs and terms in all three languages reviewed by your lawyer. Publishing new terms creates a new version; new members accept the latest one.
- Admin accounts for your staff with the right roles (Admin → Users), each with two-factor login.
- `DEMO_MODE=false`.
- A test booking end to end with a real ₹15,000 payment, then cancel it within the 7 days to see the refund work.

Do **not** run `npm run db:seed-demo` on the live server: it deletes everything. It refuses to run unless `DEMO_MODE=true`.

## 6. Backups

- The `backup` service writes a compressed database dump to `./backups` every night at 02:30 and keeps 30 days.
- Uploaded files (KYC documents, receipts, delivery photos) are in the `uploads` Docker volume. Back it up too, or set `STORAGE_DRIVER=s3` to keep files in an S3 bucket (Mumbai region) instead.
- Copy both off the server every day (for example with `rclone` to S3 or Google Drive). A backup on the same disk is not a backup.
- To restore: `gunzip -c backups/mercury-YYYYMMDD-0230.sql.gz | docker compose exec -T db psql -U mercury -d mercury`.

## 7. Updating

```bash
git pull
docker compose up -d --build
```

Migrations run automatically when the web container starts. Updates take about a minute; the midnight closing simply runs when the worker is back if it was down at midnight.

## 8. Keeping an eye on it

- `https://<your domain>/api/health` returns 200 when the database is reachable; `workerAgeSec` above 300 means the worker has stopped. Point a free uptime monitor (UptimeRobot, Better Stack) at it.
- The admin dashboard warns when the worker is not running and when a closing failed. Admin → Daily closing can retry a failed day after the cause is fixed.
- `docker compose logs --since 1h worker` shows what the worker did.

## Running without Docker

On a plain server: install Node.js 22 and PostgreSQL 16, then

```bash
npm ci && npm run build
npm run db:migrate && npm run db:seed
npm run start      # keep running with pm2 or systemd, behind nginx or Caddy for HTTPS
npm run worker     # a second long-running process
```

Run exactly one worker. Several web processes are fine if they share `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` and the file storage (use S3).
