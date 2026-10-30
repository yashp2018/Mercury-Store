/**
 * Demo data for walkthroughs and staff training. IT WIPES THE DATABASE FIRST.
 *
 *   npm run db:seed-demo            (needs DEMO_MODE=true, or pass --force)
 *
 * It replays eight weeks of business through the real engine, ending now:
 * members join and book, cooling-off ends, the tree fills, every midnight closing runs,
 * scooter bonuses are earned, outlets receive stock and hand over scooters, KYC is reviewed,
 * and weekly payouts are generated, exported and paid. The newest payout batch is left open,
 * and a few payments, KYC files and tickets are left waiting so every admin queue has work in it.
 */
import "./env";
import { readFile } from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { NOMINEE_RELATIONS } from "../src/content/india";
import { audit } from "../src/lib/audit";
import { setClockOffset } from "../src/lib/clock";
import { memberCode, nextId, outletCode, ticketNo } from "../src/lib/codes";
import { db, pool, raw, withTx } from "../src/lib/db";
import { addDays, addDaysToInstant, diffDays, istDate, istDayStart, weekday, weekStartOf } from "../src/lib/dates";
import { runClosing } from "../src/lib/engine/closing";
import { runDailyJobs } from "../src/lib/engine/jobs";
import { applyBankResults, exportBatchCsv, generatePayoutBatch } from "../src/lib/engine/payouts";
import { runPlacement } from "../src/lib/engine/placement";
import { MinHeap } from "../src/lib/heap";
import { notify } from "../src/lib/notify";
import { cancelBooking, confirmPayment, createPayment, rejectPayment, startBooking } from "../src/lib/services/booking";
import { advanceDelivery, allocateVehicle, assignOrderOutlet, completeDelivery } from "../src/lib/services/delivery";
import { reviewKyc, submitKyc } from "../src/lib/services/kyc";
import { assignPins, generatePins, recordPinSale, redeemPin, revealPin } from "../src/lib/services/pins";
import { markRefundProcessed } from "../src/lib/services/refunds";
import { invalidateSettingsCache } from "../src/lib/settings";
import { saveBuffer } from "../src/lib/storage";
import { demoAadhaar } from "../src/lib/validators";
import { seedBase } from "./seed";

/* ------------------------------------------------------------------ */
/* Settings                                                             */
/* ------------------------------------------------------------------ */

const DAYS = Number(process.env.DEMO_DAYS ?? 56);
const REAL_NOW = new Date();
const TODAY = istDate(REAL_NOW);
const START = weekStartOf(addDays(TODAY, -DAYS));
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "Admin@12345";

/* ------------------------------------------------------------------ */
/* Deterministic randomness                                             */
/* ------------------------------------------------------------------ */

let seed = 20261024;
function rand(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rand() * a.length)];
const chance = (p: number) => rand() < p;
const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
const weighted = <T,>(items: readonly [T, number][]): T => {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [v, w] of items) {
    r -= w;
    if (r <= 0) return v;
  }
  return items[items.length - 1][0];
};

/** An instant on a business date, IST. */
const at = (date: string, h: number, m = 0) => new Date(istDayStart(date).getTime() + (h * 60 + m) * 60_000);
const plusMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

/* ------------------------------------------------------------------ */
/* People and places                                                    */
/* ------------------------------------------------------------------ */

const FIRST = [
  "Amit", "Ankita", "Alpesh", "Bhavesh", "Bhumi", "Bhakti", "Chetan", "Chirag", "Darshan", "Dhaval", "Dhruvi", "Devang", "Ekta", "Foram",
  "Gaurav", "Hemali", "Hiren", "Harshad", "Ishaan", "Jignesh", "Jinal", "Ketan", "Kinjal", "Komal", "Krupa", "Mansi", "Manoj", "Mehul",
  "Nilesh", "Nirav", "Nisha", "Paresh", "Payal", "Pooja", "Priya", "Rupal", "Riya", "Sagar", "Sanjay", "Sneha", "Tejal", "Trupti",
  "Umesh", "Vaishali", "Vipul", "Yash", "Hardik", "Jayshree", "Kunal", "Mitesh", "Neha", "Pratik", "Rajesh", "Sejal", "Tushar", "Urvi",
  "Varsha", "Zalak", "Arjun", "Divya", "Gopal", "Heena", "Jatin", "Kavita", "Lalit", "Minal", "Naresh", "Pinal", "Ravi", "Shital",
];
const LAST = [
  "Patel", "Shah", "Desai", "Joshi", "Mehta", "Parmar", "Solanki", "Chauhan", "Trivedi", "Bhatt", "Panchal", "Rathod", "Prajapati", "Vyas",
  "Pandya", "Makwana", "Gohil", "Jadeja", "Rana", "Soni", "Dave", "Pathak", "Amin", "Kapadia", "Mistry", "Nayak", "Raval", "Sheth",
  "Upadhyay", "Vaghela", "Chaudhary", "Barot", "Dalal", "Rabari", "Bhavsar",
];
const SOCIETIES = ["Shantinagar", "Gokuldham", "Ambika Park", "Sahjanand", "Shreeji Vihar", "Laxmi Kunj", "Vrundavan", "Nandanvan", "Sarvoday", "Jalaram Nagar"];

type Place = { city: string; district: string; state: string; pins: string[]; weight: number };
const PLACES: Place[] = [
  { city: "Vadodara", district: "Vadodara", state: "Gujarat", pins: ["390005", "390007", "390020", "390021", "390023"], weight: 34 },
  { city: "Vadodara", district: "Vadodara", state: "Gujarat", pins: ["390001", "390018", "390019", "390022"], weight: 30 },
  { city: "Anand", district: "Anand", state: "Gujarat", pins: ["388001", "388120"], weight: 12 },
  { city: "Ahmedabad", district: "Ahmedabad", state: "Gujarat", pins: ["380015", "380009"], weight: 9 },
  { city: "Surat", district: "Surat", state: "Gujarat", pins: ["395007"], weight: 5 },
  { city: "Bharuch", district: "Bharuch", state: "Gujarat", pins: ["392001"], weight: 4 },
  { city: "Godhra", district: "Panchmahal", state: "Gujarat", pins: ["389001"], weight: 3 },
  { city: "Nadiad", district: "Kheda", state: "Gujarat", pins: ["387001"], weight: 3 },
];
const BANKS: [string, string][] = [
  ["State Bank of India", "SBIN0"],
  ["Bank of Baroda", "BARB0"],
  ["HDFC Bank", "HDFC0"],
  ["ICICI Bank", "ICIC0"],
  ["Axis Bank", "UTIB0"],
  ["Kotak Mahindra Bank", "KKBK0"],
];
const COLOURS: [string, number][] = [
  ["red", 35],
  ["sky-blue", 25],
  ["grey", 20],
  ["white", 20],
];

/* ------------------------------------------------------------------ */
/* Placeholder documents                                                */
/* ------------------------------------------------------------------ */

/** A one-page PDF with a title and a few lines, clearly marked as a demo document. */
function demoPdf(title: string, lines: string[]): Buffer {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`).replace(/[^\x20-\x7e]/g, "?");
  const content = [
    "0.88 0.15 0.11 rg 0 292 600 8 re f",
    `BT /F1 20 Tf 40 245 Td (${esc(title)}) Tj ET`,
    ...lines.map((l, i) => `BT /F1 12 Tf 40 ${210 - i * 20} Td (${esc(l)}) Tj ET`),
    "BT /F1 10 Tf 40 24 Td (Sample document created by the Mercury Alliance demo data. Not a real record.) Tj ET",
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 300] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const photoCache = new Map<string, Buffer>();
async function scooterPhoto(colour: string): Promise<Buffer> {
  if (!photoCache.has(colour)) {
    photoCache.set(colour, await readFile(path.join(process.cwd(), "public/images", `dlx-${colour}-small.png`)));
  }
  return photoCache.get(colour)!;
}

/* ------------------------------------------------------------------ */
/* Timestamps: rows written by a step get that step's simulated time    */
/* ------------------------------------------------------------------ */

const STAMPED: [string, string[]][] = [
  ["members", ["created_at", "updated_at"]],
  ["bookings", ["created_at", "updated_at"]],
  ["payments", ["created_at"]],
  ["refunds", ["created_at"]],
  ["notifications", ["created_at"]],
  ["outbox_messages", ["created_at"]],
  ["ledger_entries", ["created_at"]],
  ["delivery_orders", ["created_at", "updated_at"]],
  ["delivery_events", ["created_at"]],
  ["kyc_records", ["created_at", "updated_at"]],
  ["outlet_commissions", ["created_at"]],
  ["scooter_achievements", ["created_at"]],
  ["audit_logs", ["created_at"]],
  ["activation_pins", ["created_at"]],
  ["vehicles", ["created_at", "updated_at"]],
  ["payout_batches", ["created_at"]],
];

async function stamped<T>(when: Date, fn: () => Promise<T>): Promise<T> {
  const marks = (await raw.one<Record<string, number | Date>>(
    `select clock_timestamp() as mark_ts, ${STAMPED.map(([t]) => `(select coalesce(max(id), 0) from ${t}) as "${t}"`).join(", ")}`,
  ))!;
  const result = await fn();
  const iso = when.toISOString();
  const markTs = (marks.mark_ts as Date).toISOString();
  const sql = [
    ...STAMPED.map(([t, cols]) => `update ${t} set ${cols.map((c) => `${c} = '${iso}'`).join(", ")} where id > ${Number(marks[t])}`),
    `update files set created_at = '${iso}' where created_at >= '${markTs}'`,
  ].join(";\n");
  await pool.query(sql);
  return result;
}

/* ------------------------------------------------------------------ */
/* Event queue                                                          */
/* ------------------------------------------------------------------ */

type Ev = { t: Date; seq: number; label: string; fn: (t: Date) => Promise<unknown> };
let seq = 0;
const queue = new MinHeap<Ev>((a, b) => a.t.getTime() - b.t.getTime() < 0 || (a.t.getTime() === b.t.getTime() && a.seq < b.seq));
function schedule(t: Date, label: string, fn: (t: Date) => Promise<unknown>) {
  if (t.getTime() >= REAL_NOW.getTime()) return; // the future is not simulated
  queue.push({ t, seq: seq++, label, fn });
}

/* ------------------------------------------------------------------ */
/* State kept by the simulation                                         */
/* ------------------------------------------------------------------ */

type Person = {
  id: number;
  code: string;
  name: string;
  mobile: string;
  place: Place;
  pincode: string;
  lang: string;
  colour: string;
  bookingId: number | null;
  active: boolean;
  directsA: number;
  directsB: number;
  kyc: "NONE" | "PENDING" | "APPROVED" | "REJECTED";
  kycId: number | null;
  scripted: boolean;
  weightBonus: number;
};

const people = new Map<number, Person>();
const ADMINS = { super: 1, finance: 0, operations: 0, support: 0 };
const OUTLET: Record<string, number> = {};
let productId = 0;
let mobileSeq = 0;
let accountSeq = 0;
let receiptSeq = 0;
const deliveryCodes = new Map<number, string>();
const orderStepDate = new Map<number, string>();
const counts = { joined: 0, booked: 0, cancelled: 0, delivered: 0, closings: 0, batches: 0 };

function newName() {
  return `${pick(FIRST)} ${pick(LAST)}`;
}
function newMobile() {
  mobileSeq++;
  const base = 7_200_000_000 + mobileSeq * 7_919;
  return String(base);
}
function panFor(id: number, surname: string) {
  const L = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let n = id * 7_919 + 104_729;
  let s = "";
  for (let i = 0; i < 3; i++) {
    s += L[n % L.length];
    n = Math.floor(n / L.length);
  }
  return `${s}P${surname[0].toUpperCase()}${String(id % 10_000).padStart(4, "0")}${L[id % L.length]}`;
}

/* ------------------------------------------------------------------ */
/* Member actions                                                       */
/* ------------------------------------------------------------------ */

async function register(
  t: Date,
  sponsorId: number,
  team: "A" | "B",
  opts: { name?: string; mobile?: string; place?: Place; pincode?: string; lang?: string; scripted?: boolean; weightBonus?: number } = {},
): Promise<Person> {
  const name = opts.name ?? newName();
  const place = opts.place ?? weighted(PLACES.map((p) => [p, p.weight] as [Place, number]));
  const pincode = opts.pincode ?? pick(place.pins);
  const lang = opts.lang ?? weighted([["gu", 55], ["hi", 25], ["en", 20]] as [string, number][]);
  const mobile = opts.mobile ?? newMobile();
  const [first, ...rest] = name.split(" ");
  const surname = rest.join(" ") || first;
  const id = await stamped(t, () =>
    withTx(async (tx) => {
      const id = await nextId(tx, "members");
      const dob = `${between(1968, 2001)}-${String(between(1, 12)).padStart(2, "0")}-${String(between(1, 28)).padStart(2, "0")}`;
      await tx.q(
        `insert into members (id, code, name, mobile, email, pan, dob, address, city, district, state, pincode, nominee_name, nominee_relation,
           sponsor_id, sponsor_team, default_team, language, marketing_consent, status, created_at, updated_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'FREE',$20,$20)`,
        [
          id,
          memberCode(id),
          name,
          mobile,
          chance(0.45) ? `${first.toLowerCase()}.${surname.toLowerCase().replace(/\s+/g, "")}${id}@example.com` : null,
          panFor(id, surname),
          dob,
          `${pick(["A", "B", "C", "D"])}-${between(1, 60)}, ${pick(SOCIETIES)} Society`,
          place.city,
          place.district,
          place.state,
          pincode,
          `${pick(FIRST)} ${surname}`,
          pick(NOMINEE_RELATIONS.slice(0, 7)),
          sponsorId,
          team,
          chance(0.5) ? "A" : "B",
          lang,
          chance(0.7),
          t,
        ],
      );
      await tx.q("insert into terms_acceptances (member_id, version, accepted_at, ip) values ($1, 1, $2, null)", [id, t]);
      await notify(tx, { ownerType: "MEMBER", ownerId: id, kind: "WELCOME", vars: { code: memberCode(id) }, link: "/member/book", dedupeKey: `welcome:${id}`, sms: true });
      return id;
    }),
  );
  const p: Person = {
    id,
    code: memberCode(id),
    name,
    mobile,
    place,
    pincode,
    lang,
    colour: weighted(COLOURS),
    bookingId: null,
    active: false,
    directsA: 0,
    directsB: 0,
    kyc: "NONE",
    kycId: null,
    scripted: Boolean(opts.scripted),
    weightBonus: opts.weightBonus ?? 0,
  };
  people.set(id, p);
  const sponsor = people.get(sponsorId);
  if (sponsor) {
    if (team === "A") sponsor.directsA++;
    else sponsor.directsB++;
  }
  counts.joined++;
  return p;
}

function outletForPincode(pincode: string): string {
  if (["390005", "390007", "390020", "390021", "390023"].includes(pincode)) return "SS";
  if (["390001", "390018", "390019", "390022"].includes(pincode)) return "EO3";
  if (["388001", "388120"].includes(pincode)) return "EO4";
  return pick(["EO3", "EO4"]);
}

/** Book and pay the booking amount: online, with an outlet PIN, or by bank transfer awaiting approval. */
async function book(p: Person, t: Date, method?: "GATEWAY" | "PIN" | "OFFLINE") {
  const how = method ?? weighted([["GATEWAY", 76], ["PIN", 10], ["OFFLINE", 14]] as ["GATEWAY" | "PIN" | "OFFLINE", number][]);
  if (how === "PIN") {
    const outletId = OUTLET[outletForPincode(p.pincode)];
    const pin = await raw.one<{ id: number; code_enc: string }>(
      "select id, code_enc from activation_pins where outlet_id = $1 and status = 'ASSIGNED' and sold_to_mobile is null order by id limit 1",
      [outletId],
    );
    if (pin) {
      await stamped(plusMin(t, -45), () =>
        withTx(async (tx) => {
          await recordPinSale(tx, { outletId, pinId: pin.id, mobile: p.mobile });
          await tx.q("update activation_pins set sold_at = $2 where id = $1", [pin.id, plusMin(t, -45)]);
        }),
      );
      p.bookingId = await stamped(t, () =>
        withTx(async (tx) => {
          const b = await startBooking(tx, { memberId: p.id, productId, colour: p.colour, now: t });
          await redeemPin(tx, { memberId: p.id, bookingId: b.id, code: revealPin(pin.code_enc), now: t });
          return b.id;
        }),
      );
      p.active = true;
      counts.booked++;
      return;
    }
  }
  if (how === "OFFLINE") {
    const paymentId = await stamped(t, () =>
      withTx(async (tx) => {
        const b = await startBooking(tx, { memberId: p.id, productId, colour: p.colour, now: t });
        p.bookingId = b.id;
        receiptSeq++;
        const utr = `${pick(["SBIN", "BARB", "HDFC", "UTIB"])}R${istDate(t).replace(/-/g, "")}${String(100000 + receiptSeq * 13).slice(-6)}`;
        const proof = await saveBuffer(tx, demoPdf("Bank transfer receipt", [`Paid to: Mercury Alliance`, `Amount: Rs. 15,000`, `UTR: ${utr}`, `From: ${p.name}`]), "application/pdf", {
          ownerType: "MEMBER",
          ownerId: p.id,
          purpose: "payment-proof",
          name: "transfer-receipt.pdf",
        });
        return createPayment(tx, { bookingId: b.id, kind: "BOOKING", method: "OFFLINE", amountPaise: b.booking_amount_paise, status: "PENDING_APPROVAL", utr, proofFileId: proof, now: t });
      }),
    );
    scheduleApproval(paymentId, t);
    return;
  }
  p.bookingId = await stamped(t, () =>
    withTx(async (tx) => {
      const b = await startBooking(tx, { memberId: p.id, productId, colour: p.colour, now: t });
      const pid = await createPayment(tx, { bookingId: b.id, kind: "BOOKING", method: "GATEWAY", amountPaise: b.booking_amount_paise, gatewayOrderId: `order_demo${b.id}`, now: t });
      await confirmPayment(tx, pid, { now: t, gatewayPaymentId: `pay_demo${String(pid).padStart(8, "0")}` });
      return b.id;
    }),
  );
  p.active = true;
  counts.booked++;
}

/** Finance approves bank transfers and outlet collections the next working morning. */
function scheduleApproval(paymentId: number, submitted: Date, reject = false) {
  const day = addDays(istDate(submitted), 1);
  if (day >= TODAY) return; // the newest ones stay in the approval queue
  schedule(at(day, 10, between(15, 50)), "approve payment", async (t) => {
    await stamped(t, () =>
      withTx(async (tx) => {
        const pay = await tx.one<{ status: string; member_id: number; kind: string }>("select status, member_id, kind from payments where id = $1", [paymentId]);
        if (pay?.status !== "PENDING_APPROVAL") return;
        if (reject) {
          await rejectPayment(tx, paymentId, "We could not find this UTR in our bank statement. Check the reference and upload the correct receipt.", ADMINS.finance);
          await tx.q("update payments set approved_at = $2 where id = $1", [paymentId, t]);
          await audit(tx, { adminId: ADMINS.finance, action: "payment.reject", entityType: "payment", entityId: paymentId });
          return;
        }
        await confirmPayment(tx, paymentId, { now: t, adminId: ADMINS.finance });
        await audit(tx, { adminId: ADMINS.finance, action: "payment.approve", entityType: "payment", entityId: paymentId });
        const p = people.get(pay.member_id);
        if (p && pay.kind === "BOOKING") {
          p.active = true;
          counts.booked++;
        }
      }),
    );
  });
}

async function payBalance(p: Person, t: Date, rupees: number, viaOutlet = false) {
  if (!p.bookingId) return;
  const b = await raw.one<{ status: string; price_paise: number; paid_paise: number }>("select status, price_paise, paid_paise from bookings where id = $1", [p.bookingId]);
  if (!b || !["COOLING_OFF", "LOCKED"].includes(b.status)) return;
  const pending = await raw.one("select 1 from payments where booking_id = $1 and status = 'PENDING_APPROVAL'", [p.bookingId]);
  if (pending) return;
  const due = b.price_paise - b.paid_paise;
  const amount = Math.min(due, rupees * 100);
  if (amount <= 0) return;
  if (viaOutlet) {
    const key = outletForPincode(p.pincode);
    const outletId = OUTLET[key];
    const pid = await stamped(t, () =>
      withTx(async (tx) => {
        receiptSeq++;
        const ref = `RCPT-${String(1000 + receiptSeq * 7).padStart(5, "0")}`;
        const proof = await saveBuffer(tx, demoPdf("Outlet cash receipt", [`Received from: ${p.name} (${p.code})`, `Amount: Rs. ${(amount / 100).toLocaleString("en-IN")}`, `Receipt: ${ref}`]), "application/pdf", {
          ownerType: "OUTLET",
          ownerId: outletId,
          purpose: "payment-proof",
          name: "counter-receipt.pdf",
        });
        const id = await createPayment(tx, {
          bookingId: p.bookingId!,
          kind: "BALANCE",
          method: "OUTLET",
          amountPaise: amount,
          status: "PENDING_APPROVAL",
          utr: ref,
          proofFileId: proof,
          outletId,
          notes: `${pick(["CASH", "UPI"])} collected at ${await outletCodeOf(tx, outletId)}`,
          now: t,
        });
        await audit(tx, { adminId: null, action: "outlet.payment.record", entityType: "payment", entityId: id, after: { outletId } });
        return id;
      }),
    );
    scheduleApproval(pid, t);
    return;
  }
  await stamped(t, () =>
    withTx(async (tx) => {
      const pid = await createPayment(tx, { bookingId: p.bookingId!, kind: "BALANCE", method: "GATEWAY", amountPaise: amount, gatewayOrderId: `order_demo_bal${between(10000, 99999)}`, now: t });
      await confirmPayment(tx, pid, { now: t, gatewayPaymentId: `pay_demo_bal${String(pid).padStart(8, "0")}` });
    }),
  );
}

async function outletCodeOf(tx: { one: typeof raw.one }, id: number) {
  return (await tx.one<{ code: string }>("select code from outlets where id = $1", [id]))?.code ?? "";
}

async function submitMemberKyc(p: Person, t: Date) {
  const [bank, ifscPrefix] = pick(BANKS);
  accountSeq++;
  const account = String(30_000_000_000 + accountSeq * 104_729).slice(0, between(11, 14));
  await stamped(t, () =>
    withTx(async (tx) => {
      const doc = (title: string, lines: string[], purpose: string) =>
        saveBuffer(tx, demoPdf(title, lines), "application/pdf", { ownerType: "MEMBER", ownerId: p.id, purpose, name: `${purpose}.pdf` });
      await submitKyc(
        tx,
        "MEMBER",
        p.id,
        {
          aadhaar: demoAadhaar(p.id),
          bankAccount: account,
          ifsc: `${ifscPrefix}${String(between(1000, 99999)).padStart(6, "0")}`,
          holderName: p.name,
          bankName: bank,
          panFileId: await doc("PAN card", [p.name, `Member ${p.code}`], "kyc-pan"),
          aadhaarFrontFileId: await doc("Aadhaar card, front", [p.name, "XXXX XXXX " + demoAadhaar(p.id).slice(-4)], "kyc-aadhaar"),
          aadhaarBackFileId: await doc("Aadhaar card, back", [`${p.place.city}, ${p.place.state} ${p.pincode}`], "kyc-aadhaar"),
          chequeFileId: await doc("Cancelled cheque", [bank, p.name, `A/c ending ${account.slice(-4)}`], "kyc-bank"),
        },
        t,
      );
      const k = await tx.one<{ id: number }>("select id from kyc_records where owner_type = 'MEMBER' and owner_id = $1", [p.id]);
      p.kycId = k!.id;
    }),
  );
  p.kyc = "PENDING";
  const day = addDays(istDate(t), between(1, 2));
  if (day >= TODAY) return;
  schedule(at(day, 11, between(0, 45)), "review kyc", async (rt) => {
    const approve = !chance(0.08);
    await stamped(rt, () =>
      withTx(async (tx) => {
        await reviewKyc(tx, {
          kycId: p.kycId!,
          approve,
          reason: approve ? undefined : pick(["The PAN card photo is blurred. Upload a clearer photo.", "The cheque is not in your name. Upload a cheque or passbook page of your own account."]),
          adminId: ADMINS.operations,
        });
        await tx.q("update kyc_records set reviewed_at = $2 where id = $1", [p.kycId, rt]);
        await audit(tx, { adminId: ADMINS.operations, action: approve ? "kyc.approve" : "kyc.reject", entityType: "kyc", entityId: p.kycId });
      }),
    );
    p.kyc = approve ? "APPROVED" : "REJECTED";
    if (!approve) {
      const again = addDays(istDate(rt), between(1, 3));
      schedule(at(again, between(18, 21), between(0, 59)), "resubmit kyc", (t2) => submitMemberKyc(p, t2));
    }
  });
}

async function cancel(p: Person, t: Date) {
  if (!p.bookingId) return;
  const refundIds = await stamped(t, () => withTx((tx) => cancelBooking(tx, { bookingId: p.bookingId!, memberId: p.id, now: t, reason: "Cancelled by member" })));
  p.active = false;
  p.bookingId = null;
  counts.cancelled++;
  const day = addDays(istDate(t), 1);
  if (day >= TODAY) return;
  schedule(at(day, 11, 50), "refund", async (rt) => {
    await stamped(rt, () =>
      withTx(async (tx) => {
        for (const id of refundIds) {
          await markRefundProcessed(tx, { refundId: id, reference: `RFND${between(10_000_000, 99_999_999)}`, adminId: ADMINS.finance });
          await tx.q("update refunds set processed_at = $2 where id = $1", [id, rt]);
          await audit(tx, { adminId: ADMINS.finance, action: "refund.processed", entityType: "refund", entityId: id });
        }
      }),
    );
  });
}

/* ------------------------------------------------------------------ */
/* Sponsor choice: busy members attract more referrals                  */
/* ------------------------------------------------------------------ */

function chooseSponsor(): { sponsor: Person; team: "A" | "B" } {
  const pool = [...people.values()].filter((p) => p.active && !p.scripted);
  const items = pool.map((p) => [p, Math.min(26, 1 + p.weightBonus + 1.6 * (p.directsA + p.directsB))] as [Person, number]);
  const sponsor = weighted(items);
  const weaker: "A" | "B" = sponsor.directsA <= sponsor.directsB ? "A" : "B";
  const team = chance(0.65) ? weaker : weaker === "A" ? "B" : "A";
  return { sponsor, team };
}

/* ------------------------------------------------------------------ */
/* Outlets, stock and deliveries                                        */
/* ------------------------------------------------------------------ */

const OUTLET_DEFS = [
  { key: "WH", type: "WAREHOUSE" as const, business: "Mercury Warehouse Vadodara", owner: "Vipul Desai", mobile: "9876511001", address: "Plot 14, GIDC Estate, Makarpura", city: "Vadodara", district: "Vadodara", pincode: "390010", pins: [] as string[], parent: null as string | null, area: 6000, invest: 50_00_000, status: "ACTIVE" },
  { key: "SS", type: "SMART" as const, business: "Mercury Smart Showroom Alkapuri", owner: "Hetal Mehta", mobile: "9876511002", address: "G-4, Sarabhai Complex, R C Dutt Road, Alkapuri", city: "Vadodara", district: "Vadodara", pincode: "390007", pins: ["390005", "390007", "390020", "390021", "390023"], parent: "WH", area: 1500, invest: 10_00_000, status: "ACTIVE" },
  { key: "EO3", type: "EASY" as const, business: "Shree Ganesh EV Point", owner: "Chirag Solanki", mobile: "9876511003", address: "Shop 7, Sangam Char Rasta, Karelibaug", city: "Vadodara", district: "Vadodara", pincode: "390018", pins: ["390001", "390018", "390019", "390022"], parent: "SS", area: 400, invest: 5_00_000, status: "ACTIVE" },
  { key: "EO4", type: "EASY" as const, business: "Anand E-Mobility", owner: "Komal Parmar", mobile: "9876511004", address: "12, Amul Dairy Road", city: "Anand", district: "Anand", pincode: "388001", pins: ["388001", "388120"], parent: "SS", area: 350, invest: 5_00_000, status: "ACTIVE" },
  { key: "APPLIED", type: "SMART" as const, business: "Bharuch EV Hub", owner: "Naresh Rana", mobile: "9876511005", address: "Station Road, near Shaktinath", city: "Bharuch", district: "Bharuch", pincode: "392001", pins: [], parent: null, area: 1200, invest: 0, status: "APPLIED" },
  { key: "APPROVED", type: "EASY" as const, business: "Surat Green Wheels", owner: "Divya Kapadia", mobile: "9876511006", address: "B-3, Ghod Dod Road", city: "Surat", district: "Surat", pincode: "395007", pins: [], parent: null, area: 300, invest: 0, status: "APPROVED" },
];

async function createOutlets() {
  const setup = at(addDays(START, -12), 11);
  for (const o of OUTLET_DEFS) {
    await stamped(setup, () =>
      withTx(async (tx) => {
        const id = await nextId(tx, "outlets");
        OUTLET[o.key] = id;
        const pan = `AB${"CDEFGH"[id % 6]}P${o.owner.split(" ")[1][0]}${String(4000 + id * 37).padStart(4, "0")}${"KLMNP"[id % 5]}`;
        const active = o.status === "ACTIVE";
        await tx.q(
          `insert into outlets (id, code, type, parent_outlet_id, business_name, owner_name, mobile, email, pan, gstin, address, city, district, state, pincode,
             area_sqft, has_mechanic, has_furniture, has_pc, status, investment_paise, investment_mode, investment_ref, investment_date, onboarding,
             created_at, approved_at, activated_at)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'Gujarat',$14,$15,true,true,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)`,
          [
            id,
            outletCode(o.type, id),
            o.type,
            o.parent ? OUTLET[o.parent] : null,
            o.business,
            o.owner,
            o.mobile,
            `${o.owner.split(" ")[0].toLowerCase()}@example.com`,
            pan,
            o.type === "EASY" ? null : `24${pan}1Z${id}`,
            o.address,
            o.city,
            o.district,
            o.pincode,
            o.area,
            o.type !== "EASY",
            o.status,
            active ? o.invest * 100 : null,
            active ? "RTGS" : null,
            active ? `UTIBR5${istDate(setup).replace(/-/g, "")}${id}` : null,
            active ? addDays(START, -13) : null,
            JSON.stringify(
              active
                ? { boardFlex: true, brochures: true, training: true, tools: true, rtoSupport: o.type !== "EASY" || o.key === "EO3" }
                : o.status === "APPROVED"
                  ? { boardFlex: true, brochures: false, training: true, tools: false, rtoSupport: false }
                  : { boardFlex: false, brochures: false, training: false, tools: false, rtoSupport: false },
            ),
            o.status === "APPLIED" ? at(addDays(TODAY, -2), 16, 20) : at(addDays(START, -20), 12),
            o.status === "APPLIED" ? null : o.status === "APPROVED" ? at(addDays(TODAY, -6), 12) : at(addDays(START, -15), 12),
            active ? setup : null,
          ],
        );
        for (const pin of o.pins) await tx.q("insert into outlet_pincodes (outlet_id, pincode) values ($1, $2)", [id, pin]);
      }),
    );
  }
  // Outlet KYC, approved before launch.
  for (const key of ["WH", "SS", "EO3", "EO4"]) {
    const id = OUTLET[key];
    const def = OUTLET_DEFS.find((d) => d.key === key)!;
    const t = at(addDays(START, -9), 15);
    await stamped(t, () =>
      withTx(async (tx) => {
        const [bank, ifscPrefix] = pick(BANKS);
        const doc = (title: string, purpose: string) =>
          saveBuffer(tx, demoPdf(title, [def.business, def.owner]), "application/pdf", { ownerType: "OUTLET", ownerId: id, purpose, name: `${purpose}.pdf` });
        await submitKyc(
          tx,
          "OUTLET",
          id,
          {
            bankAccount: String(50_100_000_000 + id * 3_331),
            ifsc: `${ifscPrefix}${String(2000 + id).padStart(6, "0")}`,
            holderName: def.owner,
            bankName: bank,
            panFileId: await doc("PAN card", "kyc-pan"),
            chequeFileId: await doc("Cancelled cheque", "kyc-bank"),
          },
          t,
        );
        const k = await tx.one<{ id: number }>("select id from kyc_records where owner_type = 'OUTLET' and owner_id = $1", [id]);
        await reviewKyc(tx, { kycId: k!.id, approve: true, adminId: ADMINS.operations });
        await tx.q("update kyc_records set reviewed_at = $2 where id = $1", [k!.id, plusMin(t, 26 * 60)]);
      }),
    );
  }
}

let chassisSeq = 0;
/** Factory dispatch to the warehouse; it confirms receipt the next morning. */
async function factoryDispatch(t: Date, qty: number) {
  const ids: number[] = [];
  await stamped(t, () =>
    withTx(async (tx) => {
      for (let i = 0; i < qty; i++) {
        chassisSeq++;
        const colour = weighted(COLOURS);
        const v = await tx.one<{ id: number }>(
          `insert into vehicles (chassis_no, motor_no, battery_serial, product_id, colour, outlet_id, status) values ($1,$2,$3,$4,$5,null,'IN_TRANSIT') returning id`,
          [`MA1DLX26${String(chassisSeq).padStart(5, "0")}`, `BLDC26${String(chassisSeq * 7 + 1000).padStart(6, "0")}`, `LFP60V-26-${String(chassisSeq * 13 + 5000).padStart(6, "0")}`, productId, colour],
        );
        ids.push(v!.id);
        await tx.q("insert into stock_transfers (vehicle_id, from_outlet_id, to_outlet_id, status, dispatched_at, note) values ($1, null, $2, 'DISPATCHED', $3, 'From factory')", [v!.id, OUTLET.WH, t]);
      }
      await audit(tx, { adminId: ADMINS.operations, action: "stock.add", entityType: "vehicle", after: { added: qty, outlet: "WH" } });
    }),
  );
}

async function transfer(t: Date, fromKey: string, toKey: string, qty: number, colourPref?: string) {
  const vs = await raw.q<{ id: number }>(
    `select id from vehicles where outlet_id = $1 and status = 'IN_STOCK' and product_id = $2 order by (colour = $3) desc, id limit $4`,
    [OUTLET[fromKey], productId, colourPref ?? "", qty],
  );
  if (!vs.length) return 0;
  await stamped(t, () =>
    withTx(async (tx) => {
      for (const v of vs) {
        await tx.q("update vehicles set status = 'IN_TRANSIT' where id = $1", [v.id]);
        await tx.q("insert into stock_transfers (vehicle_id, from_outlet_id, to_outlet_id, status, dispatched_at) values ($1, $2, $3, 'DISPATCHED', $4)", [v.id, OUTLET[fromKey], OUTLET[toKey], t]);
      }
      await audit(tx, { adminId: null, action: "outlet.stock.dispatch", entityType: "vehicle", after: { from: fromKey, to: toKey, count: vs.length } });
    }),
  );
  return vs.length;
}

async function receiveAll(t: Date, key: string, dispatchedBefore: Date = t) {
  await stamped(t, () =>
    withTx(async (tx) => {
      const rows = await tx.q<{ id: number; vehicle_id: number }>("select id, vehicle_id from stock_transfers where to_outlet_id = $1 and status = 'DISPATCHED' and dispatched_at < $2", [OUTLET[key], dispatchedBefore]);
      for (const r of rows) {
        await tx.q("update stock_transfers set status = 'RECEIVED', received_at = $2 where id = $1", [r.id, t]);
        await tx.q("update vehicles set outlet_id = $2, status = 'IN_STOCK' where id = $1", [r.vehicle_id, OUTLET[key]]);
      }
    }),
  );
}

const KEY_BY_ID = () => Object.fromEntries(Object.entries(OUTLET).map(([k, v]) => [v, k])) as Record<number, string>;

/** Outlets work their open orders a little every day. */
async function deliveryRound(day: string) {
  const orders = await raw.q<{ id: number; status: string; outlet_id: number | null; colour_pref: string | null; member_id: number; order_no: string }>(
    `select d.id, d.status, d.outlet_id, b.colour_pref, d.member_id, d.order_no from delivery_orders d join bookings b on b.id = d.booking_id
     where d.status not in ('DELIVERED','CANCELLED') order by d.id`,
  );
  const keyOf = KEY_BY_ID();
  let minute = 0;
  for (const o of orders) {
    const last = orderStepDate.get(o.id);
    const waited = last ? diffDays(day, last) : 99;
    const t = at(day, 12, (minute += between(4, 18)));
    if (t.getTime() >= REAL_NOW.getTime()) return;
    const outletActor = { type: "OUTLET" as const, id: o.outlet_id };
    if (o.status === "CREATED") {
      await stamped(t, () => withTx((tx) => assignOrderOutlet(tx, o.id, OUTLET.EO3, { type: "ADMIN", id: ADMINS.operations })));
      orderStepDate.set(o.id, day);
      continue;
    }
    if (!o.outlet_id) continue;
    if (o.status === "ASSIGNED" && waited >= 1) {
      const key = keyOf[o.outlet_id];
      let v = await raw.one<{ id: number }>(
        "select id from vehicles where outlet_id = $1 and status = 'IN_STOCK' and product_id = $2 order by (colour = $3) desc, id limit 1",
        [o.outlet_id, productId, o.colour_pref ?? ""],
      );
      if (!v) {
        // Ask the parent outlet for a scooter; it arrives within the day.
        const parent = key === "SS" ? "WH" : "SS";
        if (parent === "SS") {
          const ssHas = await raw.one("select 1 from vehicles where outlet_id = $1 and status = 'IN_STOCK'", [OUTLET.SS]);
          if (!ssHas) {
            await transfer(plusMin(t, -200), "WH", "SS", 6);
            await receiveAll(plusMin(t, -120), "SS");
          }
        }
        await transfer(plusMin(t, -100), parent, key, 2, o.colour_pref ?? undefined);
        await receiveAll(plusMin(t, -20), key);
        v = await raw.one<{ id: number }>(
          "select id from vehicles where outlet_id = $1 and status = 'IN_STOCK' and product_id = $2 order by (colour = $3) desc, id limit 1",
          [o.outlet_id, productId, o.colour_pref ?? ""],
        );
        if (!v) continue;
      }
      await stamped(t, () => withTx((tx) => allocateVehicle(tx, o.id, v!.id, outletActor)));
      orderStepDate.set(o.id, day);
    } else if (o.status === "VEHICLE_ALLOCATED" && waited >= 1) {
      await stamped(t, () => withTx((tx) => advanceDelivery(tx, o.id, "RTO_IN_PROGRESS", outletActor)));
      orderStepDate.set(o.id, day);
    } else if (o.status === "RTO_IN_PROGRESS" && waited >= 2) {
      const code = await stamped(t, () => withTx((tx) => advanceDelivery(tx, o.id, "READY", outletActor)));
      if (code) deliveryCodes.set(o.id, code);
      orderStepDate.set(o.id, day);
    } else if (o.status === "READY" && waited >= 1 && deliveryCodes.has(o.id)) {
      const m = people.get(o.member_id);
      const colour = (await raw.one<{ colour: string }>("select v.colour from delivery_orders d join vehicles v on v.id = d.vehicle_id where d.id = $1", [o.id]))?.colour ?? "red";
      await stamped(t, () =>
        withTx(async (tx) => {
          const own = { ownerType: "OUTLET" as const, ownerId: o.outlet_id, purpose: "" };
          const photo = await saveBuffer(tx, await scooterPhoto(colour), "image/png", { ...own, purpose: "handover", name: "handover.png" });
          const note = await saveBuffer(tx, demoPdf("Delivery note", [`Order ${o.order_no}`, `Customer: ${m?.name ?? ""}`, "Received the scooter in good condition.", "Signed: customer and outlet"]), "application/pdf", { ...own, purpose: "delivery-note", name: "delivery-note.pdf" });
          const invoice = await saveBuffer(tx, demoPdf("Tax invoice", [`Order ${o.order_no}`, "Mercury DLX electric scooter", "Value: Rs. 1,35,000 incl. GST"]), "application/pdf", { ...own, purpose: "invoice", name: "invoice.pdf" });
          await completeDelivery(tx, o.id, { otp: deliveryCodes.get(o.id)!, handoverPhotoFileId: photo, deliveryNoteFileId: note, invoiceFileId: invoice }, outletActor, t);
        }),
      );
      orderStepDate.set(o.id, day);
      counts.delivered++;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Closings and payouts                                                 */
/* ------------------------------------------------------------------ */

async function endOfDay(day: string) {
  const cutoff = at(addDays(day, 1), 0, 0);
  await stamped(at(day, 23, 55), () => withTx((tx) => runPlacement(tx, cutoff)));
  const t = at(addDays(day, 1), 0, 5);
  const started = Date.now();
  const r = await stamped(t, () => runClosing(day, t));
  if (r.status !== "COMPLETED") throw new Error(`Closing ${day} ${r.status}: ${r.error ?? ""}`);
  await raw.q("update closing_runs set started_at = $2, finished_at = $3 where business_date = $1", [day, t, new Date(t.getTime() + (Date.now() - started))]);
  counts.closings++;
  if (weekday(day) === 0) {
    const ws = weekStartOf(day);
    const gt = at(addDays(day, 1), 0, 10);
    const batch = await stamped(gt, () => generatePayoutBatch(ws, gt));
    if (!batch) return;
    counts.batches++;
    // The newest batch stays open so finance can try the export and bank upload.
    const newest = at(addDays(day, 8), 0, 10).getTime() > REAL_NOW.getTime();
    if (newest) return;
    schedule(at(addDays(day, 2), 11, 5), "export payouts", (et) =>
      stamped(et, () =>
        withTx(async (tx) => {
          await exportBatchCsv(tx, batch.batchId, ADMINS.finance);
          await tx.q("update payout_batches set exported_at = $2 where id = $1", [batch.batchId, et]);
          await audit(tx, { adminId: ADMINS.finance, action: "payout.export", entityType: "payout_batch", entityId: batch.batchId });
        }),
      ),
    );
    schedule(at(addDays(day, 3), 15, 20), "bank results", async (bt) => {
      const lines = await raw.q<{ id: number }>("select id from payout_lines where batch_id = $1 and status = 'EXPORTED' order by id", [batch.batchId]);
      const failId = counts.batches === 2 && lines.length > 3 ? lines[2].id : -1;
      const csv = lines.map((l) => (l.id === failId ? `PL${l.id},,FAILED,Account closed` : `PL${l.id},UTIBN${istDate(bt).replace(/-/g, "")}${String(l.id).padStart(6, "0")},PAID`)).join("\n");
      await stamped(bt, () =>
        withTx(async (tx) => {
          await applyBankResults(tx, batch.batchId, csv, bt);
          await tx.q("update payout_batches set completed_at = $2 where id = $1 and status = 'COMPLETED'", [batch.batchId, bt]);
          await audit(tx, { adminId: ADMINS.finance, action: "payout.bank_results", entityType: "payout_batch", entityId: batch.batchId });
        }),
      );
    });
  }
}

/* ------------------------------------------------------------------ */
/* Main                                                                 */
/* ------------------------------------------------------------------ */

async function reset() {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const tables = await raw.q<{ tablename: string }>("select tablename from pg_tables where schemaname = 'public' and tablename not like '\\_\\_%'");
  await raw.q(`truncate table ${tables.map((t) => `"${t.tablename}"`).join(", ")} restart identity cascade`);
  invalidateSettingsCache();
  await seedBase({ startDate: START });
  await setClockOffset(0);
  productId = (await raw.one<{ id: number }>("select id from products where slug = 'dlx'"))!.id;
  const hash = await bcrypt.hash(process.env.DEMO_STAFF_PASSWORD ?? ADMIN_PASSWORD, 10);
  for (const [name, email, role, key] of [
    ["Finance Desk", "finance@mercuryalliance.in", "FINANCE", "finance"],
    ["Operations Desk", "operations@mercuryalliance.in", "OPERATIONS", "operations"],
    ["Support Desk", "support@mercuryalliance.in", "SUPPORT", "support"],
  ] as const) {
    const r = await raw.one<{ id: number }>("insert into admin_users (name, email, password_hash, role) values ($1, $2, $3, $4) returning id", [name, email, hash, role]);
    ADMINS[key] = r!.id;
  }
}

async function setupBusiness() {
  await createOutlets();
  // Activation PINs for counter sales.
  await stamped(at(addDays(START, -5), 12), () =>
    withTx(async (tx) => {
      const { batchNo } = await generatePins(tx, { count: 66, valuePaise: 15_000 * 100, adminId: ADMINS.finance });
      const ids = (await tx.q<{ id: number }>("select id from activation_pins where batch_no = $1 order by id", [batchNo])).map((r) => r.id);
      await assignPins(tx, { pinIds: ids.slice(0, 22), outletId: OUTLET.SS });
      await assignPins(tx, { pinIds: ids.slice(22, 44), outletId: OUTLET.EO3 });
      await assignPins(tx, { pinIds: ids.slice(44, 66), outletId: OUTLET.EO4 });
      await audit(tx, { adminId: ADMINS.finance, action: "pins.generate", entityType: "pin_batch", entityId: batchNo, after: { count: 66 } });
    }),
  );
  // Opening stock: 45 scooters to the warehouse, spread to the showroom and outlets.
  await factoryDispatch(at(addDays(START, -4), 9, 30), 45);
  await receiveAll(at(addDays(START, -3), 10), "WH");
  await transfer(at(addDays(START, -3), 15), "WH", "SS", 16);
  await receiveAll(at(addDays(START, -2), 11), "SS");
  await transfer(at(addDays(START, -2), 16), "SS", "EO3", 5);
  await transfer(at(addDays(START, -2), 16, 10), "SS", "EO4", 4);
  await receiveAll(at(addDays(START, -1), 10), "EO3");
  await receiveAll(at(addDays(START, -1), 10, 30), "EO4");
  // More PINs for the outlets in week five.
  schedule(at(addDays(START, 35), 12), "more pins", (t) =>
    stamped(t, () =>
      withTx(async (tx) => {
        const { batchNo } = await generatePins(tx, { count: 45, valuePaise: 15_000 * 100, adminId: ADMINS.finance });
        const ids = (await tx.q<{ id: number }>("select id from activation_pins where batch_no = $1 order by id", [batchNo])).map((r) => r.id);
        await assignPins(tx, { pinIds: ids.slice(0, 15), outletId: OUTLET.SS });
        await assignPins(tx, { pinIds: ids.slice(15, 30), outletId: OUTLET.EO3 });
        await assignPins(tx, { pinIds: ids.slice(30), outletId: OUTLET.EO4 });
        await audit(tx, { adminId: ADMINS.finance, action: "pins.generate", entityType: "pin_batch", entityId: batchNo, after: { count: 45 } });
      }),
    ),
  );
  // A second factory lot in week five.
  schedule(at(addDays(START, 30), 9, 30), "factory lot", (t) => factoryDispatch(t, 30));
  schedule(at(addDays(START, 31), 10), "receive lot", (t) => receiveAll(t, "WH"));
  schedule(at(addDays(START, 31), 15), "lot to showroom", (t) => transfer(t, "WH", "SS", 10));
  schedule(at(addDays(START, 32), 11), "showroom receives", (t) => receiveAll(t, "SS"));
}

/** The people a demo visitor logs in as, and their scripted stories. */
function scriptStories() {
  const story: Record<string, Person> = {};
  schedule(at(START, 10), "Rakesh joins", async (t) => {
    story.rakesh = await register(t, 1, "A", { name: "Rakesh Patel", mobile: "9876500001", place: PLACES[0], pincode: "390007", lang: "en", weightBonus: 6 });
    await book(story.rakesh, plusMin(t, 12), "GATEWAY");
    schedule(at(addDays(START, 1), 19, 40), "Rakesh KYC", (t2) => submitMemberKyc(story.rakesh, t2));
    // His first eleven referrals, both teams.
    for (let i = 0; i < 11; i++) {
      const day = addDays(START, 1 + Math.floor(i * 0.8));
      schedule(at(day, between(10, 20), between(0, 59)), "Rakesh refers", async (t2) => {
        const p = await register(t2, story.rakesh.id, i % 2 === 0 ? "A" : "B", { weightBonus: 3 });
        await book(p, plusMin(t2, between(8, 40)), "GATEWAY");
      });
    }
  });
  schedule(at(START, 11, 30), "Kiran joins", async (t) => {
    story.kiran = await register(t, 1, "B", { name: "Kiran Desai", mobile: "9876500004", place: PLACES[1], pincode: "390018", lang: "gu", weightBonus: 6 });
    await book(story.kiran, plusMin(t, 20), "GATEWAY");
    schedule(at(addDays(START, 2), 9, 15), "Kiran KYC", (t2) => submitMemberKyc(story.kiran, t2));
    for (let i = 0; i < 6; i++) {
      schedule(at(addDays(START, 1 + i), between(11, 19), between(0, 59)), "Kiran refers", async (t2) => {
        const p = await register(t2, story.kiran.id, i % 2 === 0 ? "B" : "A", { weightBonus: 3 });
        await book(p, plusMin(t2, between(8, 40)));
      });
    }
  });
  schedule(at(addDays(START, 3), 12), "Meena joins", async (t) => {
    story.meena = await register(t, story.rakesh.id, "B", { name: "Meena Shah", mobile: "9876500002", place: PLACES[0], pincode: "390020", lang: "en", scripted: true });
    await book(story.meena, plusMin(t, 25), "GATEWAY");
    schedule(at(addDays(START, 5), 20, 10), "Meena KYC", (t2) => submitMemberKyc(story.meena, t2));
    const plan: [number, "A" | "B"][] = [[12, "A"], [16, "B"], [21, "A"], [27, "A"], [34, "B"]];
    for (const [d, team] of plan) {
      schedule(at(addDays(START, d), between(11, 19), between(0, 59)), "Meena refers", async (t2) => {
        const p = await register(t2, story.meena.id, team);
        await book(p, plusMin(t2, between(10, 50)), "GATEWAY");
      });
    }
    schedule(at(addDays(START, 20), 18, 5), "Meena pays", (t2) => payBalance(story.meena, t2, 20_000));
    schedule(at(addDays(START, 41), 17, 30), "Meena pays at the showroom", (t2) => payBalance(story.meena, t2, 15_000, true));
    schedule(at(addDays(TODAY, -3), 19, 15), "Harsh registers", async (t2) => {
      story.harsh = await register(t2, story.meena.id, "A", { name: "Harsh Joshi", mobile: "9876500003", place: PLACES[0], pincode: "390021", lang: "en", scripted: true });
    });
    schedule(at(addDays(TODAY, -1), 21, 5), "Meena asks", (t2) => ticket(t2, "MEMBER", story.meena.id, "BOOKING", "Can I pay the balance in smaller parts?", "I have paid Rs. 50,000 including the booking amount. Can I keep paying Rs. 5,000 every month until the deadline?"));
  });
  return story;
}

async function ticket(t: Date, ownerType: "MEMBER" | "OUTLET", ownerId: number, category: string, subject: string, body: string, reply?: { after: number; text: string; status: string }) {
  const id = await withTx(async (tx) => {
    const id = await nextId(tx, "tickets");
    await tx.q(
      `insert into tickets (id, ticket_no, owner_type, owner_id, subject, category, status, ack_due_at, resolve_due_at, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, 'OPEN', $7, $8, $9, $9)`,
      [id, ticketNo(id), ownerType, ownerId, subject, category, new Date(t.getTime() + 48 * 3_600_000), addDaysToInstant(t, 30), t],
    );
    await tx.q("insert into ticket_messages (ticket_id, author_type, author_id, body, created_at) values ($1, $2, $3, $4, $5)", [id, ownerType, ownerId, body, t]);
    return id;
  });
  if (!reply) return;
  schedule(new Date(t.getTime() + reply.after * 3_600_000), "ticket reply", async (rt) => {
    await stamped(rt, () =>
      withTx(async (tx) => {
        await tx.q("insert into ticket_messages (ticket_id, author_type, author_id, body, created_at) values ($1, 'ADMIN', $2, $3, $4)", [id, ADMINS.support, reply.text, rt]);
        await tx.q(
          `update tickets set status = $2::ticket_status, assigned_admin_id = $3, acknowledged_at = $4, resolved_at = case when $5 then $4::timestamptz else null end, updated_at = $4 where id = $1`,
          [id, reply.status, ADMINS.support, rt, ["RESOLVED", "CLOSED"].includes(reply.status)],
        );
        const tk = await tx.one<{ ticket_no: string }>("select ticket_no from tickets where id = $1", [id]);
        await notify(tx, { ownerType, ownerId, kind: "TICKET_REPLY", vars: { ticketNo: tk!.ticket_no }, link: ownerType === "OUTLET" ? `/outlet/support/${id}` : `/member/support/${id}`, dedupeKey: `ticket-reply:${id}:${rt.getTime()}`, sms: true });
        await audit(tx, { adminId: ADMINS.support, action: "ticket.reply", entityType: "ticket", entityId: id, after: { status: reply.status } });
      }),
    );
  });
}

/** Everyone else: the daily rhythm of joins, payments, KYC and cancellations. */
function planDay(day: string, dayIndex: number) {
  // More people join as word spreads.
  const joins = Math.max(1, Math.round(1.5 + dayIndex * 0.2 + (rand() - 0.5) * 3 + (weekday(day) === 0 ? 2 : 0)));
  for (let i = 0; i < joins; i++) {
    schedule(at(day, between(9, 21), between(0, 59)), "join", async (t) => {
      if (![...people.values()].some((p) => p.active && !p.scripted)) return;
      const { sponsor, team } = chooseSponsor();
      const p = await register(t, sponsor.id, team);
      const r = rand();
      if (r < 0.86) await book(p, plusMin(t, between(5, 50)));
      else if (r < 0.93) schedule(at(addDays(day, between(1, 4)), between(10, 21), between(0, 59)), "late booking", (t2) => book(p, t2));
      // The rest keep a free ID.
    });
  }
  schedule(at(day, 8), "reminders", (t) => stamped(t, () => runDailyJobs(t)));
  // Outlets confirm yesterday's stock deliveries in the morning...
  schedule(at(day, 9, 30), "receive stock", async (t) => {
    for (const key of ["SS", "EO3", "EO4"]) await receiveAll(plusMin(t, between(0, 40)), key, istDayStart(day));
  });
  schedule(at(day, 12), "deliveries", () => deliveryRound(day));
  // ...and the showroom and warehouse top them up every afternoon.
  schedule(at(day, 15), "restock", async (t) => {
    const targets: [string, string, number][] = [["SS", "WH", 6], ["EO3", "SS", 3], ["EO4", "SS", 3]];
    let minute = 0;
    for (const [key, parent, min] of targets) {
      const have = await raw.one<{ c: number }>(
        `select (select count(*) from vehicles where outlet_id = $1 and status = 'IN_STOCK')
              + (select count(*) from stock_transfers where to_outlet_id = $1 and status = 'DISPATCHED') as c`,
        [OUTLET[key]],
      );
      const short = min - Number(have?.c ?? 0);
      if (short > 0) await transfer(plusMin(t, (minute += 10)), parent, key, short + 1);
    }
  });
  // Balance payments by members who want their scooter sooner.
  const payers = Math.round(joins * 0.18);
  for (let i = 0; i < payers; i++) {
    schedule(at(day, between(10, 22), between(0, 59)), "balance", async (t) => {
      const candidates = [...people.values()].filter((p) => p.active && p.bookingId && !p.scripted);
      if (!candidates.length) return;
      const p = pick(candidates);
      const full = chance(0.09);
      await payBalance(p, t, full ? 1_20_000 : pick([5_000, 10_000, 15_000, 20_000, 25_000, 50_000]), !full && chance(0.15));
    });
  }
  // KYC submissions by members who have booked.
  schedule(at(day, 20), "kyc", async (t) => {
    const waiting = [...people.values()].filter((p) => p.active && p.kyc === "NONE" && !p.scripted);
    let minute = 0;
    for (const p of waiting) if (chance(0.22)) await submitMemberKyc(p, plusMin(t, (minute += between(1, 6))));
  });
  // A few change their mind during the 7-day window.
  if (chance(0.3)) {
    schedule(at(day, between(10, 20), between(0, 59)), "cancel", async (t) => {
      const open = await raw.q<{ member_id: number }>("select member_id from bookings where status = 'COOLING_OFF' and cooling_off_ends_at > $1", [t]);
      const choices = open.map((o) => people.get(o.member_id)).filter((p): p is Person => Boolean(p && !p.scripted && p.directsA + p.directsB === 0));
      if (choices.length) await cancel(pick(choices), t);
    });
  }
  // One bank transfer a fortnight cannot be matched and is rejected.
  if (dayIndex % 14 === 9) {
    schedule(at(day, 14, 30), "bad transfer", async (t) => {
      const p = await register(t, chooseSponsor().sponsor.id, pick(["A", "B"] as const));
      await stamped(t, () =>
        withTx(async (tx) => {
          const b = await startBooking(tx, { memberId: p.id, productId, colour: p.colour, now: t });
          p.bookingId = b.id;
          const proof = await saveBuffer(tx, demoPdf("Payment screenshot", ["UPI payment", "Amount: Rs. 15,000"]), "application/pdf", { ownerType: "MEMBER", ownerId: p.id, purpose: "payment-proof" });
          const pid = await createPayment(tx, { bookingId: b.id, kind: "BOOKING", method: "OFFLINE", amountPaise: b.booking_amount_paise, status: "PENDING_APPROVAL", utr: `UPI${100_000_000 + ++receiptSeq * 7919}`, proofFileId: proof, now: t });
          scheduleApproval(pid, t, true);
        }),
      );
      schedule(at(addDays(day, 2), 19), "pays online instead", async (t2) => {
        const waiting = await raw.one("select 1 from payments where booking_id = $1 and status = 'PENDING_APPROVAL'", [p.bookingId]);
        if (!waiting) await book(p, t2, "GATEWAY");
      });
    });
  }
}

async function main() {
  const force = process.argv.includes("--force");
  if (process.env.NODE_ENV === "production" && !force) throw new Error("Refusing to wipe a production database. Pass --force if you really mean it.");
  if (process.env.DEMO_MODE !== "true" && !force) throw new Error("Set DEMO_MODE=true (or pass --force). This script wipes the database.");
  const t0 = Date.now();
  console.log(`Building demo data from ${START} to ${TODAY} (this wipes the database)...`);
  await reset();
  await setupBusiness();
  const story = scriptStories();

  for (let i = 0; ; i++) {
    const day = addDays(START, i);
    if (day > TODAY) break;
    schedule(at(day, 0, 30), "plan", async () => planDay(day, i));
    if (day < TODAY) schedule(at(day, 23, 50), "end of day", () => endOfDay(day));
  }
  // Recent full payments, so the outlets have orders at every stage today.
  const recent: [number, number, string][] = [[-3, 10, "EO3"], [-2, 10, "EO3"], [-1, 11, "SS"], [0, 12, "EO3"]];
  for (const [offset, hour, area] of recent) {
    schedule(at(addDays(TODAY, offset), hour, 45), "pays in full", async (t) => {
      const pins: string[] = OUTLET_DEFS.find((d) => d.key === area)!.pins;
      const candidates = [...people.values()].filter((p) => p.active && p.bookingId && !p.scripted && pins.includes(p.pincode));
      for (let i = 0; i < 30 && candidates.length; i++) {
        const p = candidates.splice(Math.floor(rand() * candidates.length), 1)[0];
        const b = await raw.one<{ status: string }>("select status from bookings where id = $1", [p.bookingId]);
        if (b?.status === "LOCKED") {
          await payBalance(p, t, 1_20_000);
          return;
        }
      }
    });
  }
  // A factory lot left yesterday, so the warehouse has a delivery to confirm.
  schedule(at(addDays(TODAY, -1), 16, 30), "factory lot on the way", (t) => factoryDispatch(t, 12));
  // Tickets and an announcement, so the support desk has history and work.
  schedule(at(addDays(START, 24), 18, 40), "ticket", (t) => ticket(t, "MEMBER", story.rakesh.id, "DELIVERY", "When will my scooter be delivered?", "I got the scooter bonus message. Which outlet will deliver it and when?", { after: 20, text: "Congratulations, Rakesh ji. Your order is with our Alkapuri showroom. They will call you within 3 days to fix the handover.", status: "RESOLVED" }));
  schedule(at(addDays(TODAY, -12), 13, 5), "ticket", async (t) => {
    const p = [...people.values()].find((x) => x.kyc === "APPROVED" && !x.scripted);
    if (p) await ticket(t, "MEMBER", p.id, "INCOME", "Why was TDS deducted from my payout?", "My matching income was more than what reached my bank. Please explain the deduction.", { after: 26, text: "TDS of 2% is deducted on income as per the Income Tax rules and deposited against your PAN. You can see it in Form 26AS. Each line is listed in your wallet statement.", status: "IN_PROGRESS" });
  });
  schedule(at(addDays(TODAY, -2), 17, 45), "outlet ticket", (t) => ticket(t, "OUTLET", OUTLET.EO3, "STOCK", "Need 5 more red scooters", "Many customers in Karelibaug want red. Please send 5 red DLX from the showroom this week."));
  schedule(at(addDays(TODAY, -5), 10), "announcement", (t) =>
    raw.q("insert into announcements (title, body, active, created_at) values ($1, $2, true, $3)", [
      JSON.stringify({ en: "Delivery camp this Sunday", hi: "इस रविवार डिलीवरी कैंप", gu: "આ રવિવારે ડિલિવરી કેમ્પ" }),
      JSON.stringify({
        en: "Scooters that are ready will be handed over at the Alkapuri Smart Showroom from 10 am. Bring your delivery code.",
        hi: "तैयार स्कूटर अलकापुरी स्मार्ट शोरूम पर सुबह 10 बजे से सौंपे जाएंगे। अपना डिलीवरी कोड साथ लाएं।",
        gu: "તૈયાર સ્કૂટર અલકાપુરી સ્માર્ટ શોરૂમ પર સવારે 10 વાગ્યાથી સોંપવામાં આવશે. તમારો ડિલિવરી કોડ સાથે લાવો.",
      }),
      t,
    ]),
  );

  let processed = 0;
  let lastDay = "";
  for (let ev = queue.pop(); ev; ev = queue.pop()) {
    const d = istDate(ev.t);
    if (d !== lastDay) {
      lastDay = d;
      if (diffDays(d, START) % 7 === 0) console.log(`  ${d}: ${counts.joined} members, ${counts.closings} closings`);
    }
    await ev.fn(ev.t);
    processed++;
  }
  // Place everyone whose 7-day window has ended by now; today's closing runs tonight.
  await stamped(REAL_NOW, () => withTx((tx) => runPlacement(tx, REAL_NOW)));
  // The demo sends no real SMS: mark the history as already delivered, without keeping one-time codes
  // (the same as the dispatcher does for real messages).
  await raw.q(
    `update outbox_messages set status = 'LOGGED', sent_at = created_at, provider_ref = 'DEMO',
       body = case when template in ('OTP', 'DELIVERY_OTP') then regexp_replace(body, '\\m[0-9]{6}\\M', '••••••', 'g') else body end,
       vars = case when template in ('OTP', 'DELIVERY_OTP') then jsonb_set(coalesce(vars, '{}'::jsonb), '{code}', '"••••••"') else vars end
     where status = 'QUEUED'`,
  );

  const s = (await raw.one<Record<string, number>>(
    `select (select count(*) from members where not is_company) as members,
            (select count(*) from bookings where status not in ('CANCELLED','REFUNDED','PENDING_PAYMENT')) as bookings,
            (select count(*) from scooter_achievements) as achievers,
            (select count(*) from delivery_orders where status = 'DELIVERED') as delivered,
            (select count(*) from delivery_orders where status not in ('DELIVERED','CANCELLED')) as open_orders,
            (select count(*) from member_awards) as awards,
            (select coalesce(sum(amount_paise), 0) from ledger_entries where type in ('MATCHING','SPILL','AWARD')) as income,
            (select count(*) from payout_batches) as batches`,
  ))!;
  console.log(`
Demo data ready in ${Math.round((Date.now() - t0) / 1000)}s: ${s.members} members, ${s.bookings} live bookings, ${s.achievers} scooter bonuses,
${s.delivered} scooters delivered (${s.open_orders} on the way), ${s.awards} lifetime awards, Rs. ${(Number(s.income) / 100).toLocaleString("en-IN")} income credited,
${s.batches} weekly payout batches, ${counts.closings} closings, ${processed} simulated events.

Log in (in demo mode the OTP is shown on screen):
  Member, big team, scooter earned ..... 9876500001  (Rakesh Patel)
  Member, 5 of 9 referrals, balance due  9876500002  (Meena Shah)
  Member, free ID, not booked yet ...... 9876500003  (Harsh Joshi)
  Warehouse Outlet ..................... 9876511001
  Smart Showroom ....................... 9876511002
  Easy Outlet .......................... 9876511003
  Admin ................................ ${process.env.ADMIN_EMAIL ?? "admin@mercuryalliance.in"} / ${ADMIN_PASSWORD}
  Finance, Operations, Support desks ... finance@ / operations@ / support@mercuryalliance.in, same password`);
}

main()
  .then(() => pool.end())
  .catch(async (err) => {
    console.error(err);
    await pool.end();
    process.exit(1);
  });
