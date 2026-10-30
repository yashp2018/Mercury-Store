import type { TFn } from "@/i18n";
import { tk } from "@/i18n/mark";
import { Badge, type Tone } from "./ui";

type Map = Record<string, [string, Tone]>;

export const STATUS: Record<string, Map> = {
  booking: {
    PENDING_PAYMENT: [tk("Payment pending"), "orange"],
    COOLING_OFF: [tk("Cancellation window"), "blue"],
    LOCKED: [tk("Booked"), "green"],
    ACHIEVED: [tk("Scooter achieved"), "green"],
    FULLY_PAID: [tk("Fully paid"), "green"],
    DELIVERED: [tk("Delivered"), "green"],
    CANCELLED: [tk("Cancelled"), "grey"],
    LAPSED: [tk("Lapsed"), "red"],
    REFUNDED: [tk("Refunded"), "grey"],
  },
  member: {
    FREE: [tk("Free ID"), "grey"],
    ACTIVE: [tk("Active"), "green"],
    LAPSED: [tk("Lapsed"), "red"],
    DEACTIVATED: [tk("Deactivated"), "grey"],
    BLOCKED: [tk("Blocked"), "red"],
  },
  payment: {
    CREATED: [tk("Started"), "grey"],
    PENDING_APPROVAL: [tk("Waiting for approval"), "orange"],
    CONFIRMED: [tk("Confirmed"), "green"],
    REJECTED: [tk("Rejected"), "red"],
    FAILED: [tk("Failed"), "red"],
    REFUNDED: [tk("Refunded"), "grey"],
  },
  kyc: {
    NOT_SUBMITTED: [tk("Not submitted"), "grey"],
    PENDING: [tk("Under review"), "orange"],
    APPROVED: [tk("Approved"), "green"],
    REJECTED: [tk("Needs changes"), "red"],
  },
  delivery: {
    CREATED: [tk("Order created"), "grey"],
    ASSIGNED: [tk("Assigned to outlet"), "blue"],
    VEHICLE_ALLOCATED: [tk("Vehicle allocated"), "blue"],
    RTO_IN_PROGRESS: [tk("RTO registration in progress"), "orange"],
    READY: [tk("Ready for handover"), "green"],
    DELIVERED: [tk("Delivered"), "green"],
    CANCELLED: [tk("Cancelled"), "grey"],
  },
  payout: {
    PENDING: [tk("Scheduled"), "blue"],
    HELD: [tk("On hold"), "orange"],
    EXPORTED: [tk("Sent to bank"), "blue"],
    PAID: [tk("Paid"), "green"],
    FAILED: [tk("Failed"), "red"],
    CANCELLED: [tk("Cancelled"), "grey"],
  },
  batch: {
    OPEN: [tk("Open"), "orange"],
    EXPORTED: [tk("Exported"), "blue"],
    COMPLETED: [tk("Completed"), "green"],
  },
  refund: {
    PENDING: [tk("Processing"), "orange"],
    PROCESSED: [tk("Refunded"), "green"],
    FAILED: [tk("Failed"), "red"],
  },
  ticket: {
    OPEN: [tk("Open"), "orange"],
    IN_PROGRESS: [tk("In progress"), "blue"],
    RESOLVED: [tk("Resolved"), "green"],
    CLOSED: [tk("Closed"), "grey"],
  },
  outlet: {
    APPLIED: [tk("Applied"), "orange"],
    APPROVED: [tk("Approved"), "blue"],
    ACTIVE: [tk("Active"), "green"],
    REJECTED: [tk("Rejected"), "grey"],
    SUSPENDED: [tk("Suspended"), "red"],
  },
  closing: {
    RUNNING: [tk("Running"), "blue"],
    COMPLETED: [tk("Completed"), "green"],
    FAILED: [tk("Failed"), "red"],
  },
  vehicle: {
    IN_TRANSIT: [tk("In transit"), "orange"],
    IN_STOCK: [tk("In stock"), "green"],
    ALLOCATED: [tk("Allocated"), "blue"],
    DELIVERED: [tk("Delivered"), "grey"],
  },
  pin: {
    UNUSED: [tk("Unused"), "grey"],
    ASSIGNED: [tk("With outlet"), "blue"],
    AVAILABLE: [tk("Ready to sell"), "blue"],
    SOLD: [tk("Sold"), "orange"],
    USED: [tk("Used"), "green"],
    CANCELLED: [tk("Cancelled"), "red"],
  },
  award: {
    CREDITED: [tk("Credited"), "green"],
    PENDING_FULFILMENT: [tk("To be dispatched"), "orange"],
    DISPATCHED: [tk("Dispatched"), "blue"],
    DELIVERED: [tk("Delivered"), "green"],
  },
};

export function statusLabel(kind: keyof typeof STATUS, status: string, t?: TFn): string {
  const s = STATUS[kind]?.[status];
  const label = s?.[0] ?? status;
  return t ? t(label) : label;
}

export function StatusBadge({ kind, status, t }: { kind: keyof typeof STATUS; status: string; t?: TFn }) {
  const s = STATUS[kind]?.[status];
  return <Badge tone={s?.[1] ?? "neutral"}>{t ? t(s?.[0] ?? status) : (s?.[0] ?? status)}</Badge>;
}
