/**
 * Creates .env from .env.example with fresh random secrets, for a first local run.
 *   npm run setup
 * It never overwrites an existing .env.
 */
import crypto from "node:crypto";
import fs from "node:fs";

if (fs.existsSync(".env")) {
  console.log(".env already exists; nothing changed.");
  process.exit(0);
}
const fill: Record<string, string> = {
  DATA_ENCRYPTION_KEY: crypto.randomBytes(32).toString("base64"),
  OTP_PEPPER: crypto.randomBytes(24).toString("hex"),
  NEXT_SERVER_ACTIONS_ENCRYPTION_KEY: crypto.randomBytes(32).toString("base64"),
};
const out = fs
  .readFileSync(".env.example", "utf8")
  .split("\n")
  .map((line) => {
    const m = /^([A-Z0-9_]+)=$/.exec(line);
    return m && fill[m[1]] ? `${m[1]}=${fill[m[1]]}` : line;
  })
  .join("\n");
fs.writeFileSync(".env", out, { mode: 0o600 });
console.log("Created .env with new secrets. Keep DATA_ENCRYPTION_KEY safe: encrypted data cannot be read without it.");
