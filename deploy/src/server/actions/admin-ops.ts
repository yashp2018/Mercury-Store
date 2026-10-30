"use server";

import { type ActionState, done, fail } from "@/lib/action-state";
import { audit } from "@/lib/audit";
import { raw, withTx } from "@/lib/db";
import { isValidDateString, weekStartOf } from "@/lib/dates";
import { applyBankResults, cancelLine, generatePayoutBatch, holdLine, releaseLine } from "@/lib/engine/payouts";
import { rupeesToPaise } from "@/lib/money";
import { notify } from "@/lib/notify";
import { UserError } from "@/lib/services/booking";
import { makeT } from "@/i18n";
import { advanceDelivery, allocateVehicle, assignOrderOutlet, cancelDelivery, checkDeliveryCode, completeDelivery, setDeliveryType } from "@/lib/services/delivery";
import { assignPins, cancelPin, generatePins } from "@/lib/services/pins";
import { saveUpload } from "@/lib/storage";
import { PINCODE_RE } from "@/lib/validators";
import { adminAction, n, s } from "@/server/admin-guard";

/* ------------------------------------------------------------------ */
/* Payouts                                                              */
/* ------------------------------------------------------------------ */

export async function generateBatchAction(_p: ActionState, fd: FormData) {
  return adminAction("payouts", async ({ admin, at, ip }) => {
    const date = s(fd, "weekStart");
    if (!isValidDateString(date)) return fail("Choose the week.");
    const ws = weekStartOf(date);
    const r = await generatePayoutBatch(ws, at).catch((e: Error) => {
      throw new UserError(e.message);
    });
    await audit(raw, { adminId: admin.id, action: "payout.generate", entityType: "payout_batch", entityId: ws, after: r, ip });
    return r ? done(`Batch created with ${r.lines} payout(s).`) : fail("A batch already exists for that week.");
  });
}

export async function payoutLineAction(_p: ActionState, fd: FormData) {
  return adminAction("payouts", async ({ admin, at, ip }) => {
    const id = n(fd, "lineId");
    const op = s(fd, "op");
    const reason = s(fd, "reason");
    await withTx(async (tx) => {
      if (op === "hold") await holdLine(tx, id, reason || "Held by finance");
      else if (op === "release") await releaseLine(tx, id);
      else if (op === "cancel") await cancelLine(tx, id, reason || "Cancelled by finance", at);
      else throw new UserError("Unknown action.");
      await audit(tx, { adminId: admin.id, action: `payout.${op}`, entityType: "payout_line", entityId: id, after: { reason }, ip });
    });
    return done(op === "hold" ? "Line held." : op === "release" ? "Line released." : "Line cancelled and amount returned to the wallet.");
  });
}

export async function bankResultsAction(_p: ActionState, fd: FormData) {
  return adminAction("payouts", async ({ admin, at, ip }) => {
    const batchId = n(fd, "batchId");
    const file = fd.get("file") as File | null;
    const text = file && typeof file !== "string" && file.size > 0 ? await file.text() : s(fd, "text");
    if (!text) return fail("Upload the bank's result file or paste its rows.");
    const r = await withTx(async (tx) => {
      const res = await applyBankResults(tx, batchId, text, at);
      await audit(tx, { adminId: admin.id, action: "payout.bank_results", entityType: "payout_batch", entityId: batchId, after: res, ip });
      return res;
    });
    return done(`${r.paid} paid, ${r.failed} failed, ${r.skipped} rows skipped.`);
  });
}

/* ------------------------------------------------------------------ */
/* Outlets                                                              */
/* ------------------------------------------------------------------ */

export async function outletDecisionAction(_p: ActionState, fd: FormData) {
  return adminAction("outlets", async ({ admin, at, ip }) => {
    const id = n(fd, "outletId");
    const op = s(fd, "op");
    const o = await raw.one<{ status: string; type: string }>("select status, type from outlets where id = $1", [id]);
    if (!o) return fail("Outlet not found.");
    await withTx(async (tx) => {
      if (op === "approve") {
        if (o.status !== "APPLIED") throw new UserError("Only new applications can be approved.");
        await tx.q("update outlets set status = 'APPROVED', approved_at = $2 where id = $1", [id, at]);
        await notify(tx, { ownerType: "OUTLET", ownerId: id, kind: "OUTLET_APPROVED", vars: { type: o.type.toLowerCase() }, dedupeKey: `outlet-approved:${id}`, sms: true });
      } else if (op === "reject") {
        await tx.q("update outlets set status = 'REJECTED', reject_reason = $2 where id = $1", [id, s(fd, "reason") || null]);
      } else if (op === "activate") {
        const amount = rupeesToPaise(s(fd, "investment"));
        const mode = s(fd, "mode");
        const ref = s(fd, "reference");
        const date = s(fd, "date");
        if (!Number.isFinite(amount) || amount <= 0) throw new UserError("Record the investment amount received.");
        if (!mode || !ref || !isValidDateString(date)) throw new UserError("Record the payment mode, reference and date.");
        await tx.q(
          "update outlets set status = 'ACTIVE', activated_at = $2, investment_paise = $3, investment_mode = $4, investment_ref = $5, investment_date = $6 where id = $1",
          [id, at, amount, mode, ref, date],
        );
      } else if (op === "suspend") {
        await tx.q("update outlets set status = 'SUSPENDED' where id = $1", [id]);
        await tx.q("delete from sessions where actor_type = 'OUTLET' and actor_id = $1", [id]);
      } else if (op === "reinstate") {
        await tx.q("update outlets set status = 'ACTIVE' where id = $1 and status = 'SUSPENDED'", [id]);
      } else throw new UserError("Unknown action.");
      await audit(tx, { adminId: admin.id, action: `outlet.${op}`, entityType: "outlet", entityId: id, before: o, ip });
    });
    return done("Saved.");
  });
}

export async function outletSetupAction(_p: ActionState, fd: FormData) {
  return adminAction("outlets", async ({ admin, ip }) => {
    const id = n(fd, "outletId");
    const o = await raw.one<{ type: string }>("select type from outlets where id = $1", [id]);
    if (!o) return fail("Outlet not found.");
    const parentCode = s(fd, "parent").toUpperCase();
    let parentId: number | null = null;
    if (parentCode) {
      const p = await raw.one<{ id: number; type: string }>("select id, type from outlets where code = $1", [parentCode]);
      if (!p) return fail("Parent outlet not found.");
      const ok = (o.type === "EASY" && p.type === "SMART") || (o.type === "SMART" && p.type === "WAREHOUSE");
      if (!ok) return fail("Easy Outlets report to a Smart Showroom, and Smart Showrooms to a Warehouse Outlet.");
      parentId = p.id;
    }
    const pins = s(fd, "pincodes").split(/[\s,]+/).filter(Boolean);
    const bad = pins.find((p) => !PINCODE_RE.test(p));
    if (bad) return fail(`${bad} is not a valid pincode.`);
    const checklist = Object.fromEntries(["boardFlex", "brochures", "training", "tools", "rtoSupport"].map((k) => [k, fd.get(k) === "on"]));
    await withTx(async (tx) => {
      const before = await tx.one("select parent_outlet_id, onboarding from outlets where id = $1", [id]);
      await tx.q("update outlets set parent_outlet_id = $2, onboarding = $3, notes = $4 where id = $1", [id, parentId, JSON.stringify(checklist), s(fd, "notes") || null]);
      await tx.q("delete from outlet_pincodes where outlet_id = $1", [id]);
      for (const p of [...new Set(pins)]) await tx.q("insert into outlet_pincodes (outlet_id, pincode) values ($1, $2)", [id, p]);
      await audit(tx, { adminId: admin.id, action: "outlet.setup", entityType: "outlet", entityId: id, before, after: { parentId, pins, checklist }, ip });
    });
    return done("Outlet setup saved.");
  });
}

/* ------------------------------------------------------------------ */
/* Deliveries and stock                                                 */
/* ------------------------------------------------------------------ */

export async function deliveryAdminAction(_p: ActionState, fd: FormData) {
  return adminAction("deliveries", async ({ admin, at, ip }) => {
    const id = n(fd, "orderId");
    const op = s(fd, "op");
    const actor = { type: "ADMIN" as const, id: admin.id };
    let message = "Saved.";
    if (op === "deliver") {
      // Checked in its own transaction so that a wrong code is counted even though nothing else is saved.
      const check = await withTx((tx) => checkDeliveryCode(tx, id, s(fd, "otp")));
      if (!check.ok) return fail(makeT("en")(check.error, check.vars));
    }
    await withTx(async (tx) => {
      if (op === "assign") {
        const o = await tx.one<{ id: number }>("select id from outlets where code = $1", [s(fd, "outlet").toUpperCase()]);
        if (!o) throw new UserError("Outlet not found.");
        await assignOrderOutlet(tx, id, o.id, actor);
      } else if (op === "allocate") {
        const v = await tx.one<{ id: number }>("select id from vehicles where chassis_no = $1", [s(fd, "chassis").toUpperCase()]);
        if (!v) throw new UserError("No vehicle with that chassis number.");
        await allocateVehicle(tx, id, v.id, actor);
      } else if (op === "rto") await advanceDelivery(tx, id, "RTO_IN_PROGRESS", actor);
      else if (op === "ready") {
        await advanceDelivery(tx, id, "READY", actor);
        message = "Marked ready. The member received a delivery code by SMS.";
      } else if (op === "type") await setDeliveryType(tx, id, s(fd, "type") === "HOME" ? "HOME" : "PICKUP", actor);
      else if (op === "cancel") await cancelDelivery(tx, id, s(fd, "reason") || "Cancelled by admin", actor);
      else if (op === "deliver") {
        const up = (k: string, p: string) => saveUpload(tx, fd.get(k) as File, { ownerType: "ADMIN", ownerId: admin.id, purpose: p });
        await completeDelivery(
          tx,
          id,
          { otp: s(fd, "otp"), handoverPhotoFileId: await up("photo", "handover"), deliveryNoteFileId: await up("note", "delivery-note"), invoiceFileId: await up("invoice", "invoice") },
          actor,
          at,
        );
        message = "Delivered. Outlet commissions are credited.";
      } else throw new UserError("Unknown action.");
      await audit(tx, { adminId: admin.id, action: `delivery.${op}`, entityType: "delivery_order", entityId: id, ip });
    });
    return done(message);
  });
}

export async function addVehiclesAction(_p: ActionState, fd: FormData) {
  return adminAction("stock", async ({ admin, at, ip }) => {
    const productId = n(fd, "productId");
    const outletCode = s(fd, "outlet").toUpperCase();
    const outlet = outletCode ? await raw.one<{ id: number }>("select id from outlets where code = $1", [outletCode]) : null;
    if (outletCode && !outlet) return fail("Outlet not found.");
    const lines = s(fd, "vehicles").split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return fail("Add one vehicle per line: chassis, motor no., battery serial, colour.");
    let added = 0;
    await withTx(async (tx) => {
      for (const line of lines) {
        const [chassis, motor, battery, colour] = line.split(/[,|]/).map((x) => x.trim());
        if (!chassis || !motor || !battery || !colour) throw new UserError(`Incomplete line: ${line}`);
        const v = await tx.one<{ id: number }>(
          `insert into vehicles (chassis_no, motor_no, battery_serial, product_id, colour, outlet_id, status) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
          [chassis.toUpperCase(), motor, battery, productId, colour.toLowerCase(), null, outlet ? "IN_TRANSIT" : "IN_STOCK"],
        );
        if (outlet) {
          await tx.q("insert into stock_transfers (vehicle_id, from_outlet_id, to_outlet_id, status, dispatched_at, note) values ($1, null, $2, 'DISPATCHED', $3, 'From factory')", [v!.id, outlet.id, at]);
        }
        added++;
      }
      await audit(tx, { adminId: admin.id, action: "stock.add", entityType: "vehicle", after: { added, outletCode }, ip });
    });
    return done(outlet ? `${added} vehicle(s) dispatched to ${outletCode}. The outlet confirms receipt.` : `${added} vehicle(s) added to company stock.`);
  });
}

export async function transferVehicleAction(_p: ActionState, fd: FormData) {
  return adminAction("stock", async ({ admin, at, ip }) => {
    const chassis = s(fd, "chassis").toUpperCase();
    const to = await raw.one<{ id: number }>("select id from outlets where code = $1 and status = 'ACTIVE'", [s(fd, "to").toUpperCase()]);
    if (!to) return fail("Destination outlet not found or not active.");
    await withTx(async (tx) => {
      const v = await tx.one<{ id: number; outlet_id: number | null; status: string }>("select * from vehicles where chassis_no = $1 for update", [chassis]);
      if (!v || v.status !== "IN_STOCK") throw new UserError("Only vehicles in stock can be transferred.");
      await tx.q("update vehicles set status = 'IN_TRANSIT', updated_at = now() where id = $1", [v.id]);
      await tx.q("insert into stock_transfers (vehicle_id, from_outlet_id, to_outlet_id, status, dispatched_at) values ($1, $2, $3, 'DISPATCHED', $4)", [v.id, v.outlet_id, to.id, at]);
      await audit(tx, { adminId: admin.id, action: "stock.transfer", entityType: "vehicle", entityId: v.id, after: { to: to.id }, ip });
    });
    return done("Transfer dispatched.");
  });
}

/* ------------------------------------------------------------------ */
/* Activation PINs and awards                                           */
/* ------------------------------------------------------------------ */

export async function generatePinsAction(_p: ActionState, fd: FormData) {
  return adminAction("pins", async ({ admin, ip }) => {
    const count = n(fd, "count");
    const value = rupeesToPaise(s(fd, "value"));
    if (!Number.isFinite(value) || value <= 0) return fail("Enter the PIN value in rupees.");
    const r = await withTx(async (tx) => {
      const res = await generatePins(tx, { count, valuePaise: value, adminId: admin.id });
      await audit(tx, { adminId: admin.id, action: "pins.generate", entityType: "pin_batch", entityId: res.batchNo, after: { count, value }, ip });
      return res;
    });
    return done(`Batch ${r.batchNo}: ${r.codes.length} PINs created. Assign them to an outlet to make them usable.`, { batchNo: r.batchNo });
  });
}

export async function assignPinsAction(_p: ActionState, fd: FormData) {
  return adminAction("pins", async ({ admin, ip }) => {
    const outlet = await raw.one<{ id: number }>("select id from outlets where code = $1", [s(fd, "outlet").toUpperCase()]);
    if (!outlet) return fail("Outlet not found.");
    const batch = s(fd, "batch");
    const qty = n(fd, "qty");
    const ids = await raw.q<{ id: number }>("select id from activation_pins where batch_no = $1 and status = 'UNUSED' order by id limit $2", [batch, qty > 0 ? qty : 1_000]);
    if (!ids.length) return fail("No unused PINs in that batch.");
    const count = await withTx(async (tx) => {
      const c = await assignPins(tx, { pinIds: ids.map((x) => x.id), outletId: outlet.id });
      await audit(tx, { adminId: admin.id, action: "pins.assign", entityType: "pin_batch", entityId: batch, after: { outletId: outlet.id, count: c }, ip });
      return c;
    });
    return done(`${count} PIN(s) assigned.`);
  });
}

export async function cancelPinAction(_p: ActionState, fd: FormData) {
  return adminAction("pins", async ({ admin, ip }) => {
    const id = n(fd, "pinId");
    await withTx(async (tx) => {
      await cancelPin(tx, id);
      await audit(tx, { adminId: admin.id, action: "pins.cancel", entityType: "pin", entityId: id, ip });
    });
    return done("PIN cancelled.");
  });
}

export async function awardFulfilmentAction(_p: ActionState, fd: FormData) {
  return adminAction("awards", async ({ admin, ip }) => {
    const id = n(fd, "awardId");
    const status = s(fd, "status") === "DELIVERED" ? "DELIVERED" : "DISPATCHED";
    await withTx(async (tx) => {
      await tx.q(
        "update member_awards set status = $2, fulfilled_at = case when $2 = 'DELIVERED' then now() else fulfilled_at end, note = coalesce($3, note) where id = $1 and is_physical",
        [id, status, s(fd, "note") || null],
      );
      await audit(tx, { adminId: admin.id, action: `award.${status.toLowerCase()}`, entityType: "member_award", entityId: id, ip });
    });
    return done("Saved.");
  });
}
