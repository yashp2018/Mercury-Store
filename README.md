# Mercury Alliance

Booking, affiliate-plan and outlet-network software for the Mercury Alliance DLX electric scooter.

One Next.js application serves four things:

| Part | Address | Who uses it |
|---|---|---|
| Public website | `/` | Visitors: the DLX, the business plan, outlet finder, delivery tracking, registration |
| Member portal | `/member` | Members: booking and payments, team tree, income, wallet, KYC, referral links, support |
| Outlet portal | `/outlet` | Easy Outlets, Smart Showrooms, Warehouse Outlets: deliveries, stock, counter payments, PINs, commission |
| Admin panel | `/admin` | Your staff: approvals, KYC, closings, payouts, outlets, stock, content, settings, reports, audit log |

A background **worker** runs next to the website. It places members in the tree when their 7-day cancellation window ends, runs the midnight closing (matching, spill, awards, scooter bonus), generates the weekly payout batch after Sunday's closing, sends reminders and SMS, and processes gateway refunds.

The public site and both portals work in English, Hindi and Gujarati. The admin panel is in English.

---

## Try it on your computer

You need **Node.js 22** and **PostgreSQL 16** (or Docker to run PostgreSQL for you).

```bash
npm ci
npm run setup               # creates .env with fresh secrets (DEMO_MODE=true for trying it out)
docker compose -f docker-compose.dev.yml up -d   # PostgreSQL on localhost:5432 (skip if you have your own)
npm run db:migrate
npm run db:seed-demo        # builds 8 weeks of demo business. It WIPES the database first.
npm run dev                 # website on http://localhost:3000
npm run worker              # in a second terminal: placements, midnight closings, SMS
```

For a clean start without demo data, run `npm run db:seed` instead of `db:seed-demo`. It creates only the company root ID, the first admin, the DLX model, the terms and the content pages.

### Demo logins

In demo mode every OTP and the admin's two-factor code are shown on the screen, so no phone is needed.

| Log in as | Where | Mobile or email |
|---|---|---|
| Member with a big team, scooter earned and delivered | `/login` | 9876500001 (Rakesh Patel) |
| Member with 5 of 9 referrals and a balance to pay | `/login` | 9876500002 (Meena Shah) |
| Member with a free ID who has not booked yet | `/login` | 9876500003 (Harsh Joshi) |
| Warehouse Outlet | `/outlet/login` | 9876511001 |
| Smart Showroom | `/outlet/login` | 9876511002 |
| Easy Outlet | `/outlet/login` | 9876511003 |
| Super Admin | `/admin/login` | admin@mercuryalliance.in / Admin@12345 |
| Finance, Operations and Support desks | `/admin/login` | finance@ / operations@ / support@mercuryalliance.in, same password |

The first admin login asks you to set up an authenticator app (Google Authenticator, Microsoft Authenticator). In demo mode the current code is also shown on the page.

**Admin → Tools** has a demo clock. Move time forward by an hour, a day, a week or a month to watch cooling-off end, members get placed, midnight closings pay income and the weekly payout batch appear. You can also simulate a batch of new joins there.

---

## The plan as built

| Rule | Setting today |
|---|---|
| ID registration | Free, one ID per PAN, 18 or older |
| DLX price | ₹1,35,000 |
| Booking amount | ₹15,000 (activates the ID) |
| Cancellation window | 7 days, full refund; placement happens after it ends |
| Balance | ₹1,20,000 within 12 months, instalments from ₹1,000; one 3-month extension by admin |
| E-Scooty Bonus | 9 counted personal referrals in either team: the balance is waived, any balance already paid goes back to the wallet |
| Sales Matching Bonus | ₹1,500 per pair; first pair 2:1 or 1:2, then 1:1; needs one personal referral in each team; 10 pairs a day, the rest flushed; unmatched carry forward for life |
| Spill Matching Bonus | 15% of the matching bonus your personal referrals earn, only while your own ID is active |
| Lifetime Award-Reward | 11 levels, from 10:10 → ₹5,000 to 1,00,000:1,00,000 → ₹1 crore |
| Closing | Every night at midnight (India time) |
| Payouts | Monday to Sunday weeks, paid the following Wednesday by NEFT after TDS (2% placeholder), minimum ₹500, KYC and bank verification required |
| Outlet commission | Easy Outlet ₹4,000 per delivery; Smart Showroom ₹6,000 per own delivery plus ₹2,000 per delivery by its Easy Outlets; Warehouse ₹1,000 per delivery in its network |

Every amount and rule above is a setting in **Admin → Plan settings**, with an "effective from" date so a change never rewrites past closings. The full rules, with examples and edge cases, are in [docs/PLAN_RULES.md](docs/PLAN_RULES.md).

---

## Changing the logo and pictures

The logo is a square placeholder for now. To use your final logo:

1. Replace `public/brand/logo.svg` with your square logo (SVG is best; keep the file name).
2. Replace the app icons with PNG versions of the same logo: `public/brand/icon-180.png` (180×180), `icon-192.png`, `icon-512.png` and `favicon-48.png`.
3. The words "MERCURY ALLIANCE" next to the logo are text in `src/components/ui.tsx` (the `Logo` component). If your new logo already contains the name, use `<Logo withWordmark={false} />` or delete the text there.

Scooter photos are in `public/images` (`dlx-red.png`, `lineup.png` and one small picture per colour). Product name, price, colours, specifications and photos can also be edited in **Admin → Products**.

## Things you can change without a developer

- Plan amounts, caps, percentages, awards, TDS rates, outlet commissions: **Admin → Plan settings**
- Price and details of the DLX, or new models: **Admin → Products**
- Company name, address, CIN, GSTIN, grievance officer, bank details for transfers: **Admin → Content**
- Refund policy, privacy policy, grievance page, FAQs (in all three languages), terms and conditions versions, dashboard announcements: **Admin → Content**
- Staff accounts and their roles (Super Admin, Finance, Operations, Support): **Admin → Users**

## Commands

| Command | What it does |
|---|---|
| `npm run setup` | Creates `.env` from `.env.example` with fresh secrets (never overwrites) |
| `npm run dev` | Website in development mode |
| `npm run build` / `npm run start` | Production build and server |
| `npm run worker` | Background worker (keep one running in production) |
| `npm run db:migrate` | Apply database migrations |
| `npm run db:seed` | Base data for a new installation (safe to run again) |
| `npm run db:seed-demo` | Demo data. Wipes the database. Refuses unless `DEMO_MODE=true` |
| `npm test` | Plan engine and safeguard tests (refunds, payment references, delivery codes, PINs, bank checks). They use a separate `mercury_test` database (`createdb mercury_test` once, or set `TEST_DATABASE_URL`) |
| `npm run test:perf` | Placement and closing with 200,000+ members |
| `npm run typecheck` | TypeScript check |
| `npx tsx scripts/i18n-check.ts` | Lists text missing a Hindi or Gujarati translation |

## Project layout

```
src/app/(public)     website pages
src/app/member       member portal
src/app/outlet       outlet portal
src/app/admin        admin panel
src/app/api          files, CSV exports, Razorpay webhook, health check
src/lib/engine       placement, midnight closing, payouts, scheduled jobs
src/lib/services     booking and payments, KYC, deliveries, activation PINs, refunds
src/lib/db           database schema (Drizzle) and connection
src/i18n             Hindi and Gujarati translations
src/content          terms, policies, product text, Indian states
scripts              migrate, seed, demo data, translation check
worker               background worker
tests                plan engine tests
drizzle              SQL migrations
docs                 plan rules, deployment, operations, SMS templates
```

## Going live

Read [docs/DEPLOY.md](docs/DEPLOY.md). In short:

1. A server in India (for example AWS Mumbai `ap-south-1`) with Docker, and your domain pointing at it.
2. `.env` from `.env.example` with `DEMO_MODE=false`, strong secrets, Razorpay keys, MSG91 with DLT-approved templates ([docs/SMS_TEMPLATES.md](docs/SMS_TEMPLATES.md)) and the RazorpayX penny-drop setup.
3. `docker compose up -d --build` starts PostgreSQL, the website, the worker, HTTPS and nightly backups.
4. Work through the "Before you launch" checklist on the admin dashboard.

[docs/OPERATIONS.md](docs/OPERATIONS.md) is the daily and weekly routine for your finance and operations staff.

## Before you launch: legal and tax review

This software follows the plan you approved, but whether the plan may be offered is a legal question, not a software one. Before members join:

- Have a lawyer review the plan and the terms against the Consumer Protection (Direct Selling) Rules, 2021 and the Prize Chits and Money Circulation Schemes (Banning) Act, 1978. The site already shows income disclaimers, a 7-day full-refund window, a grievance page and versioned terms that every member accepts.
- Have your CA confirm the TDS treatment and rates. The 2% placeholder matches section 194H as amended from 1 October 2024; set the confirmed rates in Admin → Plan settings. Admin → Reports gives quarterly TDS data by PAN for your returns.
- Fill in the company details, grievance officer and policies in Admin → Content, so they appear in the footer and on the legal pages.
#   m e r c u r y a l l i a n c e  
 #   m e r c u r y a l l i a n c e  
 