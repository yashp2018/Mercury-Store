import type { Tx } from "@/lib/db";

const pad = (n: number, w: number) => String(n).padStart(w, "0");

export const memberCode = (id: number) => `MA${pad(id, 7)}`;
export const bookingNo = (id: number) => `BK${pad(id, 7)}`;
export const receiptNo = (id: number) => `RC${pad(id, 8)}`;
export const orderNo = (id: number) => `DO${pad(id, 7)}`;
export const ticketNo = (id: number) => `TK${pad(id, 7)}`;
export const outletCode = (type: "WAREHOUSE" | "SMART" | "EASY", id: number) =>
  `${{ WAREHOUSE: "WH", SMART: "SS", EASY: "EO" }[type]}-${pad(id, 4)}`;

/** Reserve the next serial id of a table so a human-readable code can be written in the same insert. */
export async function nextId(tx: Tx, table: string): Promise<number> {
  const row = await tx.one<{ id: number }>(`select nextval(pg_get_serial_sequence($1, 'id')) as id`, [table]);
  if (!row) throw new Error(`No sequence for ${table}`);
  return Number(row.id);
}
