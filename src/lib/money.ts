const inrWhole = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const inrPaise = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const plain = new Intl.NumberFormat("en-IN");

/** Format integer paise as Indian rupees, e.g. 13500000 -> ₹1,35,000 */
export function formatINR(paise: number | null | undefined): string {
  const p = Number(paise ?? 0);
  return p % 100 === 0 ? inrWhole.format(p / 100) : inrPaise.format(p / 100);
}

/** Signed format with explicit + for credits. */
export function formatSignedINR(paise: number): string {
  return paise > 0 ? `+${formatINR(paise)}` : paise < 0 ? `−${formatINR(-paise)}` : formatINR(0);
}

export function formatNumber(n: number | null | undefined): string {
  return plain.format(Number(n ?? 0));
}

/** Parse a rupee amount typed by a person ("1,35,000.50") into paise. Returns NaN when invalid. */
export function rupeesToPaise(input: string | number | null | undefined): number {
  if (input === null || input === undefined) return Number.NaN;
  const s = String(input).replace(/[₹,\s]/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return Number.NaN;
  const [whole, frac = ""] = s.split(".");
  return Number(whole) * 100 + Number((frac + "00").slice(0, 2));
}

/** paise -> rupees string without symbol, for CSV exports (e.g. "31760.00"). */
export function paiseToRupeeString(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Apply a basis-point rate and round down to the paise. 1500 bp = 15%. */
export function applyBp(paise: number, bp: number): number {
  return Math.floor((paise * bp) / 10_000);
}
