import { nextId, orderNo } from "@/lib/codes";
import type { Tx } from "@/lib/db";
import { addDaysToInstant, fmtDate, istDate } from "@/lib/dates";
import { hashCode, randomDigits, safeEqual } from "@/lib/crypto";
import { UserError } from "@/lib/errors";
import { addLedger } from "@/lib/ledger";
import { notify } from "@/lib/notify";
import { getPlanSettings } from "@/lib/settings";
import { isLocale, makeT } from "@/i18n";
import { tk } from "@/i18n/mark";

export type DeliveryStatus =
  | "CREATED"
  | "ASSIGNED"
  | "VEHICLE_ALLOCATED"
  | "RTO_IN_PROGRESS"
  | "READY"
  | "DELIVERED"
  | "CANCELLED";

export const DELIVERY_STEPS: DeliveryStatus[] = ["CREATED", "ASSIGNED", "VEHICLE_ALLOCATED", "RTO_IN_PROGRESS", "READY", "DELIVERED"];

export const DELIVERY_LABELS: Record<DeliveryStatus, string> = {
  CREATED: tk("Order created"),
  ASSIGNED: tk("Assigned to outlet"),
  VEHICLE_ALLOCATED: tk("Vehicle allocated"),
  RTO_IN_PROGRESS: tk("RTO registration in progress"),
  READY: tk("Ready for handover"),
  DELIVERED: tk("Delivered"),
  CANCELLED: tk("Cancelled"),
};

type Actor = { type: "ADMIN" | "OUTLET" | "SYSTEM" | "MEMBER"; id?: number | null };

async function event(tx: Tx, orderId: number, status: string, actor: Actor, note?: string) {
  await tx.q("insert into delivery_events (order_id, status, note, actor_type, actor_id) values ($1, $2, $3, $4, $5)", [
    orderId,
    status,
    note ?? null,
    actor.type,
    actor.id ?? null,
  ]);
}

/**
 * Pick the outlet for a pincode: an Easy Outlet serving it, then a Smart Showroom serving it,
 * then the least busy Easy/Smart outlet in the same district, then the same state.
 */
export async function autoAssignOutlet(
  tx: Tx,
  where: { pincode: string | null; district: string | null; state: string | null },
): Promise<number | null> {
  const pick = async (sql: string, params: unknown[]) =>
    (await tx.one<{ id: number }>(sql, params))?.id ?? null;
  const load = `(select count(*) from delivery_orders d where d.outlet_id = o.id and d.status not in ('DELIVERED','CANCELLED'))`;
  if (where.pincode) {
    for (const type of ["EASY", "SMART"]) {
      const id = await pick(
        `select o.id from outlets o join outlet_pincodes p on p.outlet_id = o.id
         where p.pincode = $1 and o.type = $2 and o.status = 'ACTIVE' order by ${load}, o.id limit 1`,
        [where.pincode, type],
      );
      if (id) return id;
    }
  }
  if (where.district) {
    const id = await pick(
      `select o.id from outlets o where lower(o.district) = lower($1) and o.type in ('EASY','SMART') and o.status = 'ACTIVE'
       order by case o.type when 'EASY' then 0 else 1 end, ${load}, o.id limit 1`,
      [where.district],
    );
    if (id) return id;
  }
  if (where.state) {
    const id = await pick(
      `select o.id from outlets o where lower(o.state) = lower($1) and o.type in ('EASY','SMART') and o.status = 'ACTIVE'
       order by case o.type when 'EASY' then 0 else 1 end, ${load}, o.id limit 1`,
      [where.state],
    );
    if (id) return id;
  }
  return null;
}

/** Create the delivery order for a booking that was achieved or fully paid. Idempotent per booking. */
export async function createDeliveryOrder(
  tx: Tx,
  bookingId: number,
  source: "ACHIEVEMENT" | "FULL_PAYMENT",
  at: Date,
): Promise<number> {
  const existing = await tx.one<{ id: number }>("select id from delivery_orders where booking_id = $1", [bookingId]);
  if (existing) return existing.id;
  const b = await tx.one<{ member_id: number; colour_pref: string | null; pincode: string | null; district: string | null; state: string | null; name: string }>(
    `select b.member_id, b.colour_pref, m.pincode, m.district, m.state, m.name
     from bookings b join members m on m.id = b.member_id where b.id = $1`,
    [bookingId],
  );
  if (!b) throw new UserError("Booking not found");
  const settings = await getPlanSettings(tx, istDate(at));
  const outletId = await autoAssignOutlet(tx, b);
  const id = await nextId(tx, "delivery_orders");
  const due = addDaysToInstant(at, settings.deliveryTargetDays);
  await tx.q(
    `insert into delivery_orders (id, order_no, booking_id, member_id, outlet_id, source, type, status, due_at, assigned_at, colour_final)
     values ($1, $2, $3, $4, $5, $6, 'PICKUP', $7, $8, $9, null)`,
    [id, orderNo(id), bookingId, b.member_id, outletId, source, outletId ? "ASSIGNED" : "CREATED", due, outletId ? at : null],
  );
  await event(tx, id, "CREATED", { type: "SYSTEM" }, source === "ACHIEVEMENT" ? "Scooter bonus achieved" : "Balance fully paid");
  if (outletId) {
    await event(tx, id, "ASSIGNED", { type: "SYSTEM" }, "Auto-assigned by pincode");
    await notify(tx, {
      ownerType: "OUTLET",
      ownerId: outletId,
      kind: "OUTLET_DELIVERY_ASSIGNED",
      vars: { orderNo: orderNo(id), name: b.name, pincode: b.pincode ?? "", due: fmtDate(due) },
      link: `/outlet/deliveries/${id}`,
      dedupeKey: `order-assigned:${id}:${outletId}`,
      sms: true,
    });
  }
  return id;
}

async function getOrder(tx: Tx, orderId: number) {
  const o = await tx.one<{
    id: number;
    order_no: string;
    booking_id: number;
    member_id: number;
    outlet_id: number | null;
    status: DeliveryStatus;
    vehicle_id: number | null;
    otp_hash: string | null;
    otp_expires_at: Date | null;
    otp_attempts: number;
  }>("select * from delivery_orders where id = $1 for update", [orderId]);
  if (!o) throw new UserError("Delivery order not found");
  return o;
}

async function memberUpdate(tx: Tx, o: { id: number; order_no: string; member_id: number }, status: DeliveryStatus, extra = "") {
  // The status words go inside a translated template, so translate them for the member too.
  const m = await tx.one<{ language: string }>("select language from members where id = $1", [o.member_id]);
  const t = makeT(isLocale(m?.language) ? m.language : "en");
  await notify(tx, {
    ownerType: "MEMBER",
    ownerId: o.member_id,
    kind: "DELIVERY_STATUS",
    vars: { orderNo: o.order_no, status: t(DELIVERY_LABELS[status]) + extra },
    link: "/member/vehicle",
    dedupeKey: `delivery:${o.id}:${status}`,
    sms: status === "READY" || status === "DELIVERED",
  });
}

export async function assignOrderOutlet(tx: Tx, orderId: number, outletId: number, actor: Actor) {
  const o = await getOrder(tx, orderId);
  if (["DELIVERED", "CANCELLED"].includes(o.status)) throw new UserError("This order is closed.");
  const outlet = await tx.one<{ status: string; type: string }>("select status, type from outlets where id = $1", [outletId]);
  if (!outlet || outlet.status !== "ACTIVE") throw new UserError("Pick an active outlet.");
  if (o.vehicle_id) {
    await tx.q("update vehicles set status = 'IN_STOCK', updated_at = now() where id = $1", [o.vehicle_id]);
  }
  await tx.q(
    "update delivery_orders set outlet_id = $2, status = 'ASSIGNED', vehicle_id = null, assigned_at = now(), updated_at = now() where id = $1",
    [orderId, outletId],
  );
  await event(tx, orderId, "ASSIGNED", actor, `Assigned to outlet #${outletId}`);
  const m = await tx.one<{ name: string; pincode: string | null }>("select name, pincode from members where id = $1", [o.member_id]);
  await notify(tx, {
    ownerType: "OUTLET",
    ownerId: outletId,
    kind: "OUTLET_DELIVERY_ASSIGNED",
    vars: { orderNo: o.order_no, name: m?.name ?? "", pincode: m?.pincode ?? "", due: "" },
    link: `/outlet/deliveries/${orderId}`,
    dedupeKey: `order-assigned:${orderId}:${outletId}`,
  });
}

export async function allocateVehicle(tx: Tx, orderId: number, vehicleId: number, actor: Actor) {
  const o = await getOrder(tx, orderId);
  if (!["ASSIGNED", "VEHICLE_ALLOCATED"].includes(o.status)) throw new UserError("Assign an outlet before allocating a vehicle.");
  const v = await tx.one<{ id: number; outlet_id: number | null; status: string; colour: string; product_id: number; chassis_no: string }>(
    "select * from vehicles where id = $1 for update",
    [vehicleId],
  );
  const booking = await tx.one<{ product_id: number }>("select product_id from bookings where id = $1", [o.booking_id]);
  if (!v || v.status !== "IN_STOCK") throw new UserError("That vehicle is not in stock.");
  if (v.outlet_id !== o.outlet_id) throw new UserError("The vehicle must be in stock at the assigned outlet.");
  if (v.product_id !== booking?.product_id) throw new UserError("The vehicle model does not match the booking.");
  if (o.vehicle_id && o.vehicle_id !== vehicleId) {
    await tx.q("update vehicles set status = 'IN_STOCK', updated_at = now() where id = $1", [o.vehicle_id]);
  }
  await tx.q("update vehicles set status = 'ALLOCATED', updated_at = now() where id = $1", [vehicleId]);
  await tx.q(
    "update delivery_orders set vehicle_id = $2, colour_final = $3, status = 'VEHICLE_ALLOCATED', updated_at = now() where id = $1",
    [orderId, vehicleId, v.colour],
  );
  await event(tx, orderId, "VEHICLE_ALLOCATED", actor, `Chassis ${v.chassis_no}, colour ${v.colour}`);
  await memberUpdate(tx, o, "VEHICLE_ALLOCATED", ` (${v.colour})`);
}

export async function setDeliveryType(tx: Tx, orderId: number, type: "HOME" | "PICKUP", actor: Actor) {
  const o = await getOrder(tx, orderId);
  if (["DELIVERED", "CANCELLED"].includes(o.status)) throw new UserError("This order is closed.");
  await tx.q("update delivery_orders set type = $2, updated_at = now() where id = $1", [orderId, type]);
  await event(tx, orderId, o.status, actor, type === "HOME" ? "Changed to home delivery" : "Changed to store pickup");
}

export async function advanceDelivery(tx: Tx, orderId: number, to: "RTO_IN_PROGRESS" | "READY", actor: Actor): Promise<string | null> {
  const o = await getOrder(tx, orderId);
  const allowedFrom: Record<string, DeliveryStatus[]> = {
    RTO_IN_PROGRESS: ["VEHICLE_ALLOCATED"],
    READY: ["RTO_IN_PROGRESS", "VEHICLE_ALLOCATED"],
  };
  if (!allowedFrom[to].includes(o.status)) throw new UserError(`Cannot move from ${DELIVERY_LABELS[o.status]} to ${DELIVERY_LABELS[to]}.`);
  let code: string | null = null;
  if (to === "READY") {
    code = randomDigits(6);
    await tx.q(
      "update delivery_orders set status = 'READY', otp_hash = $2, otp_expires_at = now() + interval '30 days', otp_attempts = 0, updated_at = now() where id = $1",
      [orderId, hashCode(code, `delivery:${orderId}`)],
    );
    await notify(tx, {
      ownerType: "MEMBER",
      ownerId: o.member_id,
      kind: "DELIVERY_OTP",
      vars: { code, orderNo: o.order_no },
      link: "/member/vehicle",
      dedupeKey: `delivery-otp:${orderId}:${Date.now()}`,
      sms: true,
    });
  } else {
    await tx.q("update delivery_orders set status = $2, updated_at = now() where id = $1", [orderId, to]);
  }
  await event(tx, orderId, to, actor);
  await memberUpdate(tx, o, to);
  return code;
}

/** Send a fresh handover code when the customer has lost the first one. The old code stops working. */
export async function resendDeliveryCode(tx: Tx, orderId: number, actor: Actor): Promise<string> {
  const o = await getOrder(tx, orderId);
  if (o.status !== "READY") throw new UserError("A delivery code exists only once the order is ready for handover.");
  const code = randomDigits(6);
  await tx.q("update delivery_orders set otp_hash = $2, otp_expires_at = now() + interval '30 days', otp_attempts = 0, updated_at = now() where id = $1", [
    orderId,
    hashCode(code, `delivery:${orderId}`),
  ]);
  await notify(tx, {
    ownerType: "MEMBER",
    ownerId: o.member_id,
    kind: "DELIVERY_OTP",
    vars: { code, orderNo: o.order_no },
    link: "/member/vehicle",
    dedupeKey: `delivery-otp:${orderId}:${Date.now()}`,
    sms: true,
  });
  await event(tx, orderId, "READY", actor, "New delivery code sent");
  return code;
}

/** Wrong delivery codes allowed before the code stops working and a new one has to be sent. */
export const MAX_DELIVERY_CODE_ATTEMPTS = 5;

function codeUsable(o: { otp_hash: string | null; otp_expires_at: Date | null; otp_attempts: number }): string | null {
  if (!o.otp_hash) return tk("There is no delivery code for this order. Send the customer a new code.");
  if (o.otp_attempts >= MAX_DELIVERY_CODE_ATTEMPTS) return tk("Too many wrong codes. Send the customer a new code.");
  if (o.otp_expires_at && o.otp_expires_at.getTime() <= Date.now()) return tk("This delivery code has expired. Send the customer a new code.");
  return null;
}

/**
 * Checks the customer's delivery code before the handover is saved. Run it in its own transaction: a wrong
 * code is counted and that count must stick even though the handover itself does not go ahead.
 */
export async function checkDeliveryCode(
  tx: Tx,
  orderId: number,
  code: string,
): Promise<{ ok: true } | { ok: false; error: string; vars?: Record<string, number> }> {
  const o = await getOrder(tx, orderId);
  if (o.status !== "READY") return { ok: false, error: tk("Mark the order ready before handover.") };
  const unusable = codeUsable(o);
  if (unusable) return { ok: false, error: unusable };
  if (safeEqual(o.otp_hash!, hashCode(code.trim(), `delivery:${orderId}`))) return { ok: true };
  const attempts = o.otp_attempts + 1;
  await tx.q("update delivery_orders set otp_attempts = $2, updated_at = now() where id = $1", [orderId, attempts]);
  const left = MAX_DELIVERY_CODE_ATTEMPTS - attempts;
  if (left <= 0) {
    await event(tx, orderId, "READY", { type: "SYSTEM" }, "Delivery code blocked after too many wrong attempts");
    return { ok: false, error: tk("Too many wrong codes. Send the customer a new code.") };
  }
  return left === 1
    ? { ok: false, error: tk("The delivery code is incorrect. 1 try left before it stops working.") }
    : { ok: false, error: tk("The delivery code is incorrect. {count} tries left before it stops working."), vars: { count: left } };
}

/** Final handover: verifies the member's delivery code, closes the booking and credits outlet commissions. */
export async function completeDelivery(
  tx: Tx,
  orderId: number,
  input: { otp: string; handoverPhotoFileId: string | null; deliveryNoteFileId: string | null; invoiceFileId: string | null },
  actor: Actor,
  at: Date,
) {
  const o = await getOrder(tx, orderId);
  if (o.status !== "READY") throw new UserError("Mark the order ready before handover.");
  const unusable = codeUsable(o);
  if (unusable) throw new UserError(unusable);
  if (!safeEqual(o.otp_hash!, hashCode(input.otp.trim(), `delivery:${orderId}`)))
    throw new UserError("The delivery code is incorrect. Ask the customer for the code sent to their phone.");
  if (!input.handoverPhotoFileId || !input.deliveryNoteFileId || !input.invoiceFileId)
    throw new UserError("Upload the handover photo, signed delivery note and tax invoice.");
  await tx.q(
    `update delivery_orders set status = 'DELIVERED', delivered_at = $2, handover_photo_file_id = $3, delivery_note_file_id = $4,
       invoice_file_id = $5, otp_hash = null, updated_at = now() where id = $1`,
    [orderId, at, input.handoverPhotoFileId, input.deliveryNoteFileId, input.invoiceFileId],
  );
  await tx.q("update bookings set status = 'DELIVERED', delivered_at = $2, updated_at = now() where id = $1", [o.booking_id, at]);
  if (o.vehicle_id) await tx.q("update vehicles set status = 'DELIVERED', updated_at = now() where id = $1", [o.vehicle_id]);
  await event(tx, orderId, "DELIVERED", actor);
  await memberUpdate(tx, o, "DELIVERED");
  await creditOutletCommissions(tx, orderId, at);
}

export async function creditOutletCommissions(tx: Tx, orderId: number, at: Date) {
  const o = await tx.one<{ outlet_id: number | null; order_no: string }>("select outlet_id, order_no from delivery_orders where id = $1", [orderId]);
  if (!o?.outlet_id) return;
  const settings = await getPlanSettings(tx, istDate(at));
  const c = settings.outletCommissions;
  const outlet = await tx.one<{ id: number; type: string; parent_outlet_id: number | null }>(
    "select id, type, parent_outlet_id from outlets where id = $1",
    [o.outlet_id],
  );
  if (!outlet) return;
  const lines: { outletId: number; role: string; amount: number }[] = [];
  const parentOf = async (id: number | null) =>
    id ? await tx.one<{ id: number; type: string; parent_outlet_id: number | null }>("select id, type, parent_outlet_id from outlets where id = $1", [id]) : undefined;

  if (outlet.type === "EASY") {
    lines.push({ outletId: outlet.id, role: "DELIVERER", amount: c.easyPaise });
    const smart = await parentOf(outlet.parent_outlet_id);
    if (smart?.type === "SMART") {
      lines.push({ outletId: smart.id, role: "SMART_PARENT", amount: c.smartPerEasyPaise });
      const wh = await parentOf(smart.parent_outlet_id);
      if (wh?.type === "WAREHOUSE") lines.push({ outletId: wh.id, role: "WAREHOUSE", amount: c.warehousePaise });
    }
  } else if (outlet.type === "SMART") {
    lines.push({ outletId: outlet.id, role: "DELIVERER", amount: c.smartOwnPaise });
    const wh = await parentOf(outlet.parent_outlet_id);
    if (wh?.type === "WAREHOUSE") lines.push({ outletId: wh.id, role: "WAREHOUSE", amount: c.warehousePaise });
  } else {
    lines.push({ outletId: outlet.id, role: "DELIVERER", amount: c.warehousePaise });
  }

  for (const l of lines) {
    if (l.amount <= 0) continue;
    const ledgerId = await addLedger(tx, {
      ownerType: "OUTLET",
      ownerId: l.outletId,
      type: "OUTLET_COMMISSION",
      amountPaise: l.amount,
      refType: "delivery_order",
      refId: orderId,
      businessDate: istDate(at),
      note: `${o.order_no} · ${l.role.replace("_", " ").toLowerCase()}`,
      idempotencyKey: `outlet-comm:${orderId}:${l.outletId}`,
    });
    await tx.q(
      `insert into outlet_commissions (order_id, outlet_id, role, amount_paise, ledger_entry_id)
       values ($1, $2, $3, $4, $5) on conflict do nothing`,
      [orderId, l.outletId, l.role, l.amount, ledgerId],
    );
  }
}

export async function cancelDelivery(tx: Tx, orderId: number, reason: string, actor: Actor) {
  const o = await getOrder(tx, orderId);
  if (o.status === "DELIVERED") throw new UserError("A delivered order cannot be cancelled.");
  if (o.vehicle_id) await tx.q("update vehicles set status = 'IN_STOCK', updated_at = now() where id = $1", [o.vehicle_id]);
  await tx.q("update delivery_orders set status = 'CANCELLED', cancel_reason = $2, vehicle_id = null, updated_at = now() where id = $1", [
    orderId,
    reason,
  ]);
  await event(tx, orderId, "CANCELLED", actor, reason);
}
