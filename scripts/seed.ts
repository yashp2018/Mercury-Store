/**
 * Base data every installation needs: the company root ID, the first admin,
 * the DLX model, terms v1, CMS pages and the closing start date.
 * Safe to run more than once.
 */
import "./env";
import bcrypt from "bcryptjs";
import { CMS_DEFAULTS, DEFAULT_COMPANY, TERMS_V1 } from "../src/content/legal";
import { DLX } from "../src/content/products";
import { memberCode } from "../src/lib/codes";
import { now as clockNow } from "../src/lib/clock";
import { pool, withTx } from "../src/lib/db";
import { istDate } from "../src/lib/dates";
import { ensureRootNode } from "../src/lib/engine/placement";

export async function seedBase(opts: { startDate?: string; adminEmail?: string; adminPassword?: string } = {}) {
  const at = await clockNow();
  await withTx(async (tx) => {
    const root = await tx.one<{ id: number }>("select id from members where is_company limit 1");
    let rootId = root?.id;
    if (!rootId) {
      const r = await tx.one<{ id: number }>(
        `insert into members (id, code, name, mobile, pan, status, is_company, default_team, city, district, state)
         values (1, $1, 'Mercury Alliance (Company)', '9000000001', 'AAACM0001A', 'ACTIVE', true, 'A', 'Vadodara', 'Vadodara', 'Gujarat')
         returning id`,
        [memberCode(1)],
      );
      rootId = r!.id;
      await tx.q("select setval(pg_get_serial_sequence('members','id'), greatest((select max(id) from members), 1))");
    }
    // The root has always been placed: anything queued after launch can be placed under it.
    await ensureRootNode(tx, rootId, new Date("2000-01-01T00:00:00Z"));

    const email = (opts.adminEmail ?? process.env.ADMIN_EMAIL ?? "admin@mercuryalliance.in").toLowerCase();
    const password = opts.adminPassword ?? process.env.ADMIN_PASSWORD ?? "Admin@12345";
    await tx.q(
      `insert into admin_users (name, email, password_hash, role) values ('Super Admin', $1, $2, 'SUPER_ADMIN')
       on conflict (email) do nothing`,
      [email, await bcrypt.hash(password, 10)],
    );

    await tx.q(
      `insert into products (slug, name, tagline, description, specs, colours, images, price_paise, active, sort_order)
       values ($1, $2, $3, $4, $5, $6, $7, $8, true, 1)
       on conflict (slug) do nothing`,
      [
        DLX.slug,
        DLX.name,
        JSON.stringify(DLX.tagline),
        JSON.stringify(DLX.description),
        JSON.stringify(DLX.specs),
        JSON.stringify(DLX.colours),
        JSON.stringify(DLX.images),
        DLX.pricePaise,
      ],
    );

    await tx.q(
      `insert into terms_versions (version, body_en, body_hi, body_gu, published_at) values (1, $1, $2, $3, now())
       on conflict (version) do nothing`,
      [TERMS_V1.en, TERMS_V1.hi, TERMS_V1.gu],
    );
    for (const [slug, byLocale] of Object.entries(CMS_DEFAULTS)) {
      for (const [locale, doc] of Object.entries(byLocale)) {
        await tx.q(
          `insert into cms_pages (slug, locale, title, body) values ($1, $2, $3, $4) on conflict (slug, locale) do nothing`,
          [slug, locale, doc.title, doc.body],
        );
      }
    }
    await tx.q(
      `insert into app_state (key, value) values ('company_profile', $1::jsonb) on conflict (key) do nothing`,
      [JSON.stringify(DEFAULT_COMPANY)],
    );
    await tx.q(
      `insert into app_state (key, value) values ('closing_start_date', $1::jsonb) on conflict (key) do nothing`,
      [JSON.stringify(opts.startDate ?? istDate(at))],
    );
  });
}

if (process.argv[1]?.endsWith("seed.ts")) {
  seedBase()
    .then(async () => {
      console.log("Base data ready. Admin login: /admin/login");
      await pool.end();
    })
    .catch(async (err) => {
      console.error(err);
      await pool.end();
      process.exit(1);
    });
}
