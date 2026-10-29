/**
 * Lists text that still needs a Hindi or Gujarati translation.
 *
 *   npx tsx scripts/i18n-check.ts            missing keys per language (exit code 1 if any)
 *   npx tsx scripts/i18n-check.ts --json     all keys, grouped by file, as JSON
 *   npx tsx scripts/i18n-check.ts --unused   dictionary entries no longer used in the code
 *
 * It collects t("...") and tk("...") strings everywhere, plus the error messages that
 * member and outlet screens translate with t(err.message). The admin panel stays in English.
 */
import fs from "node:fs";
import path from "node:path";
import gu from "../src/i18n/gu";
import hi from "../src/i18n/hi";

const ROOT = path.resolve(import.meta.dirname, "..");
const SKIP = [/^src\/content\/products\.ts$/, /^src\/i18n\//];
const ADMIN_ONLY = [/^src\/app\/admin\//, /^src\/app\/api\/admin\//, /^src\/components\/admin-shell/, /^src\/components\/charts/, /^src\/server\/actions\/admin-/, /^src\/server\/admin-guard/];
/** Files whose UserError / UploadError messages reach members or outlets. */
const ERROR_SOURCES = [
  "src/lib/services/booking.ts",
  "src/lib/services/kyc.ts",
  "src/lib/services/pins.ts",
  "src/lib/services/delivery.ts",
  "src/lib/storage.ts",
  "src/server/actions/member.ts",
  "src/server/actions/outlet.ts",
  "src/server/actions/public.ts",
];

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name) && !/^src\/i18n\/(hi|gu)/.test(path.relative(ROOT, p))) out.push(p);
  }
  return out;
}

const STR = String.raw`"((?:[^"\\]|\\.)*)"`;
const T_CALL = new RegExp(String.raw`\b(?:t|tk)\(\s*` + STR, "g");
const ERR_CALL = new RegExp(String.raw`\bnew (?:UserError|UploadError)\(\s*` + STR, "g");

export function collectKeys(): Map<string, string> {
  const keys = new Map<string, string>(); // key -> first file
  for (const file of walk(path.join(ROOT, "src"))) {
    const rel = path.relative(ROOT, file).split(path.sep).join("/");
    if (ADMIN_ONLY.some((r) => r.test(rel)) || SKIP.some((r) => r.test(rel))) continue;
    const src = fs.readFileSync(file, "utf8");
    const add = (raw: string) => {
      const key = JSON.parse(`"${raw}"`) as string;
      if (!keys.has(key)) keys.set(key, rel);
    };
    for (const m of src.matchAll(T_CALL)) add(m[1]);
    if (ERROR_SOURCES.includes(rel)) for (const m of src.matchAll(ERR_CALL)) add(m[1]);
  }
  return keys;
}

function main() {
  const keys = collectKeys();
  const args = process.argv.slice(2);
  if (args.includes("--json")) {
    const byFile: Record<string, string[]> = {};
    for (const [k, f] of keys) (byFile[f] ??= []).push(k);
    console.log(JSON.stringify(byFile, null, 2));
    return;
  }
  const dicts: Record<string, Record<string, string>> = { hi, gu };
  if (args.includes("--unused")) {
    for (const [name, d] of Object.entries(dicts)) {
      const unused = Object.keys(d).filter((k) => !keys.has(k));
      console.log(`${name}: ${unused.length} unused`);
      for (const k of unused) console.log(`  ${JSON.stringify(k)}`);
    }
    return;
  }
  let missingTotal = 0;
  for (const [name, d] of Object.entries(dicts)) {
    const missing = [...keys.keys()].filter((k) => !(k in d));
    missingTotal += missing.length;
    console.log(`${name}: ${keys.size - missing.length} of ${keys.size} translated`);
    for (const k of missing) console.log(`  missing ${JSON.stringify(k)}  (${keys.get(k)})`);
    // Placeholders must survive translation.
    for (const [k, v] of Object.entries(d)) {
      const want = (k.match(/\{\w+\}/g) ?? []).sort().join();
      const got = (v.match(/\{\w+\}/g) ?? []).sort().join();
      if (want !== got) console.log(`  placeholder mismatch in ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
    }
  }
  process.exitCode = missingTotal ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.dirname, "i18n-check.ts")) main();
