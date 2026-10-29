import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  bigserial,
  boolean,
  char,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

/** All money is stored as integer paise. */
const money = () => bigint({ mode: "number" });
const ts = () => timestamp({ withTimezone: true, mode: "date" });
const day = () => date({ mode: "string" });
const createdAt = () => ts().notNull().defaultNow();

export type I18nText = { en: string; hi?: string; gu?: string };

/* ------------------------------------------------------------------ */
/* Enums                                                                */
/* ------------------------------------------------------------------ */

export const memberStatus = pgEnum("member_status", ["FREE", "ACTIVE", "LAPSED", "DEACTIVATED"]);
export const teamEnum = pgEnum("team", ["A", "B"]);
export const bookingStatus = pgEnum("booking_status", [
  "PENDING_PAYMENT",
  "COOLING_OFF",
  "LOCKED",
  "ACHIEVED",
  "FULLY_PAID",
  "DELIVERED",
  "CANCELLED",
  "LAPSED",
  "REFUNDED",
]);
export const paymentKind = pgEnum("payment_kind", ["BOOKING", "BALANCE"]);
export const paymentMethod = pgEnum("payment_method", ["GATEWAY", "DEMO", "OFFLINE", "PIN", "OUTLET"]);
export const paymentStatus = pgEnum("payment_status", [
  "CREATED",
  "PENDING_APPROVAL",
  "CONFIRMED",
  "REJECTED",
  "FAILED",
  "REFUNDED",
]);
export const refundStatus = pgEnum("refund_status", ["PENDING", "PROCESSED", "FAILED"]);
export const pinStatus = pgEnum("pin_status", ["UNUSED", "ASSIGNED", "USED", "CANCELLED"]);
export const closingStatus = pgEnum("closing_status", ["RUNNING", "COMPLETED", "FAILED"]);
export const ledgerType = pgEnum("ledger_type", [
  "MATCHING",
  "SPILL",
  "AWARD",
  "OUTLET_COMMISSION",
  "REFUND",
  "TDS",
  "ADMIN_CHARGE",
  "PAYOUT",
  "PAYOUT_REVERSAL",
  "ADJUSTMENT",
]);
export const ownerType = pgEnum("owner_type", ["MEMBER", "OUTLET"]);
export const kycStatus = pgEnum("kyc_status", ["NOT_SUBMITTED", "PENDING", "APPROVED", "REJECTED"]);
export const payoutLineStatus = pgEnum("payout_line_status", [
  "PENDING",
  "HELD",
  "EXPORTED",
  "PAID",
  "FAILED",
  "CANCELLED",
]);
export const payoutBatchStatus = pgEnum("payout_batch_status", ["OPEN", "EXPORTED", "COMPLETED"]);
export const outletType = pgEnum("outlet_type", ["WAREHOUSE", "SMART", "EASY"]);
export const outletStatus = pgEnum("outlet_status", ["APPLIED", "APPROVED", "ACTIVE", "REJECTED", "SUSPENDED"]);
export const vehicleStatus = pgEnum("vehicle_status", ["IN_TRANSIT", "IN_STOCK", "ALLOCATED", "DELIVERED"]);
export const deliveryStatus = pgEnum("delivery_status", [
  "CREATED",
  "ASSIGNED",
  "VEHICLE_ALLOCATED",
  "RTO_IN_PROGRESS",
  "READY",
  "DELIVERED",
  "CANCELLED",
]);
export const adminRole = pgEnum("admin_role", ["SUPER_ADMIN", "FINANCE", "OPERATIONS", "SUPPORT"]);
export const actorType = pgEnum("actor_type", ["MEMBER", "OUTLET", "ADMIN"]);
export const ticketStatus = pgEnum("ticket_status", ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]);
export const awardStatus = pgEnum("award_status", ["CREDITED", "PENDING_FULFILMENT", "DISPATCHED", "DELIVERED"]);

/* ------------------------------------------------------------------ */
/* Members and trees                                                    */
/* ------------------------------------------------------------------ */

export const members = pgTable(
  "members",
  {
    id: serial().primaryKey(),
    code: text().notNull().unique(),
    name: text().notNull(),
    mobile: text().notNull().unique(),
    email: text(),
    pan: text().notNull().unique(),
    dob: day(),
    address: text(),
    city: text(),
    district: text(),
    state: text(),
    pincode: text(),
    nomineeName: text(),
    nomineeRelation: text(),
    status: memberStatus().notNull().default("FREE"),
    isCompany: boolean().notNull().default(false),
    isBlocked: boolean().notNull().default(false),
    blockReason: text(),
    sponsorId: integer().references((): AnyPgColumn => members.id),
    sponsorTeam: teamEnum(),
    originalSponsorId: integer(),
    sponsorReassignedAt: ts(),
    defaultTeam: teamEnum().notNull().default("A"),
    language: text().notNull().default("en"),
    marketingConsent: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (t) => [index().on(t.sponsorId), index().on(t.status)],
);

/**
 * Binary placement tree. LEFT = Team A, RIGHT = Team B.
 * Spine columns make "extreme bottom of a leg" placement O(1):
 * every node belongs to exactly one left spine and one right spine; the
 * top node of a spine stores the current tail (bottom) of that spine.
 */
export const binaryNodes = pgTable(
  "binary_nodes",
  {
    memberId: integer()
      .primaryKey()
      .references(() => members.id),
    parentId: integer(),
    position: char({ length: 1 }),
    depth: integer().notNull(),
    leftSpineTop: integer().notNull(),
    rightSpineTop: integer().notNull(),
    leftTail: integer(),
    rightTail: integer(),
    placedAt: ts().notNull(),
    countedAt: ts(),
    countedDate: day(),
  },
  (t) => [
    uniqueIndex("binary_nodes_parent_position").on(t.parentId, t.position),
    index().on(t.countedDate),
  ],
);

export const placementQueue = pgTable(
  "placement_queue",
  {
    memberId: integer()
      .primaryKey()
      .references(() => members.id),
    bookingId: integer().notNull(),
    sponsorId: integer().notNull(),
    team: teamEnum().notNull(),
    lockedAt: ts().notNull(),
    status: text().notNull().default("WAITING"),
    placedAt: ts(),
    reassignedFrom: integer(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.status, t.lockedAt)],
);

export const legStats = pgTable("leg_stats", {
  memberId: integer()
    .primaryKey()
    .references(() => members.id),
  leftTotal: integer().notNull().default(0),
  rightTotal: integer().notNull().default(0),
  leftCarry: integer().notNull().default(0),
  rightCarry: integer().notNull().default(0),
  directsLeft: integer().notNull().default(0),
  directsRight: integer().notNull().default(0),
  firstPairDone: boolean().notNull().default(false),
  qualifiedAt: ts(),
  lifetimePairs: integer().notNull().default(0),
  lifetimeMatchingPaise: money().notNull().default(0),
  lastClosingDate: day(),
});

/* ------------------------------------------------------------------ */
/* Products, bookings, payments                                         */
/* ------------------------------------------------------------------ */

export type ProductSpec = { label: I18nText; value: I18nText };
export type ProductColour = { key: string; name: I18nText; hex: string; image?: string };

export const products = pgTable("products", {
  id: serial().primaryKey(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  tagline: jsonb().$type<I18nText>().notNull().default({ en: "" }),
  description: jsonb().$type<I18nText>().notNull().default({ en: "" }),
  specs: jsonb().$type<ProductSpec[]>().notNull().default([]),
  colours: jsonb().$type<ProductColour[]>().notNull().default([]),
  images: jsonb().$type<string[]>().notNull().default([]),
  pricePaise: money().notNull(),
  active: boolean().notNull().default(true),
  sortOrder: integer().notNull().default(0),
  createdAt: createdAt(),
  updatedAt: createdAt(),
});

export const bookings = pgTable(
  "bookings",
  {
    id: serial().primaryKey(),
    bookingNo: text().notNull().unique(),
    memberId: integer()
      .notNull()
      .references(() => members.id),
    productId: integer()
      .notNull()
      .references(() => products.id),
    colourPref: text(),
    status: bookingStatus().notNull().default("PENDING_PAYMENT"),
    pricePaise: money().notNull(),
    bookingAmountPaise: money().notNull(),
    paidPaise: money().notNull().default(0),
    waivedPaise: money().notNull().default(0),
    confirmedAt: ts(),
    coolingOffEndsAt: ts(),
    lockedAt: ts(),
    deadlineAt: ts(),
    extendedUntil: ts(),
    extensionGrantedAt: ts(),
    extensionGrantedBy: integer(),
    achievedAt: ts(),
    fullyPaidAt: ts(),
    deliveredAt: ts(),
    cancelledAt: ts(),
    lapsedAt: ts(),
    refundedAt: ts(),
    cancelReason: text(),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (t) => [
    uniqueIndex("bookings_one_live_per_member")
      .on(t.memberId)
      .where(sql`status not in ('CANCELLED', 'REFUNDED')`),
    index().on(t.status),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: serial().primaryKey(),
    receiptNo: text().unique(),
    bookingId: integer()
      .notNull()
      .references(() => bookings.id),
    memberId: integer()
      .notNull()
      .references(() => members.id),
    kind: paymentKind().notNull(),
    method: paymentMethod().notNull(),
    amountPaise: money().notNull(),
    status: paymentStatus().notNull().default("CREATED"),
    gatewayOrderId: text(),
    gatewayPaymentId: text().unique(),
    utr: text(),
    proofFileId: uuid(),
    pinId: integer(),
    outletId: integer(),
    notes: text(),
    approvedByAdminId: integer(),
    approvedAt: ts(),
    rejectReason: text(),
    createdAt: createdAt(),
    confirmedAt: ts(),
  },
  (t) => [
    index().on(t.bookingId),
    index().on(t.status),
    index().on(t.gatewayOrderId),
    // One bank transfer (UTR) can pay only once. Rejected entries may be resubmitted.
    uniqueIndex("payments_offline_utr_unique")
      .on(t.utr)
      .where(sql`method = 'OFFLINE' and status in ('PENDING_APPROVAL', 'CONFIRMED', 'REFUNDED')`),
    // An outlet's receipt or UPI/card/cheque reference can be recorded once per outlet.
    uniqueIndex("payments_outlet_ref_unique")
      .on(t.outletId, t.utr)
      .where(sql`method = 'OUTLET' and status in ('PENDING_APPROVAL', 'CONFIRMED', 'REFUNDED')`),
  ],
);

export const refunds = pgTable(
  "refunds",
  {
    id: serial().primaryKey(),
    bookingId: integer().notNull(),
    memberId: integer().notNull(),
    paymentId: integer(),
    amountPaise: money().notNull(),
    reason: text().notNull(),
    method: text().notNull(),
    status: refundStatus().notNull().default("PENDING"),
    gatewayRefundId: text(),
    /** When a gateway refund was last sent; a retry first asks the gateway whether it already went through. */
    attemptedAt: ts(),
    reference: text(),
    note: text(),
    processedByAdminId: integer(),
    processedAt: ts(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.status)],
);

export const activationPins = pgTable(
  "activation_pins",
  {
    id: serial().primaryKey(),
    codeHash: text().notNull().unique(),
    codeEnc: text().notNull(),
    last4: text().notNull(),
    batchNo: text().notNull(),
    valuePaise: money().notNull(),
    outletId: integer(),
    status: pinStatus().notNull().default("UNUSED"),
    soldToMobile: text(),
    soldAt: ts(),
    usedByMemberId: integer(),
    usedAt: ts(),
    paymentId: integer(),
    createdByAdminId: integer(),
    cancelledAt: ts(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.outletId, t.status)],
);

/* ------------------------------------------------------------------ */
/* Closing and income                                                   */
/* ------------------------------------------------------------------ */

export const closingRuns = pgTable("closing_runs", {
  id: serial().primaryKey(),
  businessDate: day().notNull().unique(),
  status: closingStatus().notNull(),
  startedAt: ts().notNull(),
  finishedAt: ts(),
  error: text(),
  summary: jsonb().$type<Record<string, number | string>>(),
  attempts: integer().notNull().default(1),
});

export const dailyMemberClosing = pgTable(
  "daily_member_closing",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    memberId: integer().notNull(),
    businessDate: day().notNull(),
    leftNew: integer().notNull().default(0),
    rightNew: integer().notNull().default(0),
    pairsFormed: integer().notNull().default(0),
    pairsPaid: integer().notNull().default(0),
    pairsFlushed: integer().notNull().default(0),
    pairsForfeited: integer().notNull().default(0),
    matchingPaise: money().notNull().default(0),
    spillPaise: money().notNull().default(0),
    carryLeftAfter: integer().notNull().default(0),
    carryRightAfter: integer().notNull().default(0),
    leftTotalAfter: integer().notNull().default(0),
    rightTotalAfter: integer().notNull().default(0),
  },
  (t) => [uniqueIndex().on(t.memberId, t.businessDate), index().on(t.businessDate)],
);

export const spillDetails = pgTable(
  "spill_details",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    sponsorId: integer().notNull(),
    fromMemberId: integer().notNull(),
    businessDate: day().notNull(),
    basePaise: money().notNull(),
    spillPaise: money().notNull(),
    percentBp: integer().notNull(),
  },
  (t) => [uniqueIndex().on(t.fromMemberId, t.businessDate), index().on(t.sponsorId, t.businessDate)],
);

export const memberAwards = pgTable(
  "member_awards",
  {
    id: serial().primaryKey(),
    memberId: integer().notNull(),
    level: integer().notNull(),
    leftReq: integer().notNull(),
    rightReq: integer().notNull(),
    rewardPaise: money().notNull(),
    isPhysical: boolean().notNull().default(false),
    rewardLabel: text(),
    achievedOn: day().notNull(),
    status: awardStatus().notNull(),
    ledgerEntryId: bigint({ mode: "number" }),
    fulfilledAt: ts(),
    note: text(),
  },
  (t) => [uniqueIndex().on(t.memberId, t.level)],
);

export const scooterAchievements = pgTable("scooter_achievements", {
  id: serial().primaryKey(),
  memberId: integer().notNull().unique(),
  bookingId: integer().notNull(),
  achievedOn: day().notNull(),
  directCount: integer().notNull(),
  waivedPaise: money().notNull(),
  refundPaise: money().notNull(),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Wallet ledger and payouts                                            */
/* ------------------------------------------------------------------ */

export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    ownerType: ownerType().notNull(),
    ownerId: integer().notNull(),
    type: ledgerType().notNull(),
    amountPaise: money().notNull(),
    taxable: boolean().notNull().default(false),
    refType: text(),
    refId: text(),
    businessDate: day().notNull(),
    note: text(),
    idempotencyKey: text().notNull().unique(),
    createdByAdminId: integer(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.ownerType, t.ownerId, t.createdAt), index().on(t.businessDate, t.type)],
);

export const payoutBatches = pgTable("payout_batches", {
  id: serial().primaryKey(),
  weekStart: day().notNull().unique(),
  weekEnd: day().notNull(),
  status: payoutBatchStatus().notNull().default("OPEN"),
  totals: jsonb().$type<Record<string, number>>(),
  createdAt: createdAt(),
  exportedAt: ts(),
  exportedByAdminId: integer(),
  completedAt: ts(),
});

export const payoutLines = pgTable(
  "payout_lines",
  {
    id: serial().primaryKey(),
    batchId: integer()
      .notNull()
      .references(() => payoutBatches.id),
    ownerType: ownerType().notNull(),
    ownerId: integer().notNull(),
    grossPaise: money().notNull(),
    tdsPaise: money().notNull().default(0),
    chargePaise: money().notNull().default(0),
    netPaise: money().notNull(),
    status: payoutLineStatus().notNull().default("PENDING"),
    holdReason: text(),
    utr: text(),
    paidAt: ts(),
    failureReason: text(),
    beneficiaryName: text().notNull(),
    bankAccountEnc: text().notNull(),
    bankAccountLast4: text().notNull(),
    ifsc: text().notNull(),
    ledgerEntryId: bigint({ mode: "number" }),
    updatedAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.batchId, t.ownerType, t.ownerId), index().on(t.ownerType, t.ownerId)],
);

/* ------------------------------------------------------------------ */
/* KYC and files                                                        */
/* ------------------------------------------------------------------ */

export const files = pgTable("files", {
  id: uuid().primaryKey().defaultRandom(),
  ownerType: text().notNull(),
  ownerId: integer(),
  purpose: text().notNull(),
  storageKey: text().notNull(),
  mimeType: text().notNull(),
  sizeBytes: integer().notNull(),
  originalName: text(),
  createdAt: createdAt(),
});

export const kycRecords = pgTable(
  "kyc_records",
  {
    id: serial().primaryKey(),
    ownerType: ownerType().notNull(),
    ownerId: integer().notNull(),
    panNumber: text(),
    panFileId: uuid(),
    aadhaarEnc: text(),
    aadhaarLast4: text(),
    aadhaarFrontFileId: uuid(),
    aadhaarBackFileId: uuid(),
    bankAccountEnc: text(),
    bankAccountLast4: text(),
    ifsc: text(),
    bankHolderName: text(),
    bankName: text(),
    chequeFileId: uuid(),
    gstin: text(),
    pennyDropStatus: text().notNull().default("NOT_RUN"),
    pennyDropRef: text(),
    pennyDropName: text(),
    nameMatch: boolean(),
    status: kycStatus().notNull().default("NOT_SUBMITTED"),
    rejectReason: text(),
    submittedAt: ts(),
    reviewedAt: ts(),
    reviewedByAdminId: integer(),
    bankChangedAt: ts(),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.ownerType, t.ownerId), index().on(t.status)],
);

/* ------------------------------------------------------------------ */
/* Outlets, stock, deliveries                                           */
/* ------------------------------------------------------------------ */

export type OnboardingChecklist = Record<
  "boardFlex" | "brochures" | "training" | "tools" | "rtoSupport",
  boolean
>;

export const outlets = pgTable(
  "outlets",
  {
    id: serial().primaryKey(),
    code: text().notNull().unique(),
    type: outletType().notNull(),
    parentOutletId: integer().references((): AnyPgColumn => outlets.id),
    businessName: text().notNull(),
    ownerName: text().notNull(),
    mobile: text().notNull().unique(),
    email: text(),
    pan: text(),
    gstin: text(),
    address: text().notNull(),
    city: text().notNull(),
    district: text().notNull(),
    state: text().notNull(),
    pincode: text().notNull(),
    areaSqft: integer(),
    hasMechanic: boolean().notNull().default(false),
    hasFurniture: boolean().notNull().default(false),
    hasPc: boolean().notNull().default(false),
    photoFileIds: jsonb().$type<string[]>().notNull().default([]),
    preferredParent: text(),
    status: outletStatus().notNull().default("APPLIED"),
    investmentPaise: money(),
    investmentMode: text(),
    investmentRef: text(),
    investmentDate: day(),
    onboarding: jsonb()
      .$type<OnboardingChecklist>()
      .notNull()
      .default({ boardFlex: false, brochures: false, training: false, tools: false, rtoSupport: false }),
    rejectReason: text(),
    notes: text(),
    createdAt: createdAt(),
    approvedAt: ts(),
    activatedAt: ts(),
  },
  (t) => [index().on(t.status), index().on(t.district), index().on(t.state)],
);

export const outletPincodes = pgTable(
  "outlet_pincodes",
  {
    outletId: integer()
      .notNull()
      .references(() => outlets.id),
    pincode: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.outletId, t.pincode] }), index().on(t.pincode)],
);

export const vehicles = pgTable(
  "vehicles",
  {
    id: serial().primaryKey(),
    chassisNo: text().notNull().unique(),
    motorNo: text().notNull(),
    batterySerial: text().notNull(),
    productId: integer()
      .notNull()
      .references(() => products.id),
    colour: text().notNull(),
    outletId: integer(),
    status: vehicleStatus().notNull().default("IN_STOCK"),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (t) => [index().on(t.outletId, t.status)],
);

export const stockTransfers = pgTable("stock_transfers", {
  id: serial().primaryKey(),
  vehicleId: integer().notNull(),
  fromOutletId: integer(),
  toOutletId: integer().notNull(),
  status: text().notNull().default("DISPATCHED"),
  note: text(),
  dispatchedAt: ts().notNull(),
  receivedAt: ts(),
});

export const deliveryOrders = pgTable(
  "delivery_orders",
  {
    id: serial().primaryKey(),
    orderNo: text().notNull().unique(),
    bookingId: integer().notNull().unique(),
    memberId: integer().notNull(),
    outletId: integer(),
    source: text().notNull(),
    type: text().notNull().default("PICKUP"),
    status: deliveryStatus().notNull().default("CREATED"),
    vehicleId: integer(),
    colourFinal: text(),
    dueAt: ts(),
    assignedAt: ts(),
    deliveredAt: ts(),
    otpHash: text(),
    otpExpiresAt: ts(),
    /** Wrong delivery codes entered since the code was sent; at 5 the code stops working. */
    otpAttempts: integer().notNull().default(0),
    handoverPhotoFileId: uuid(),
    deliveryNoteFileId: uuid(),
    invoiceFileId: uuid(),
    cancelReason: text(),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (t) => [index().on(t.outletId, t.status), index().on(t.status)],
);

export const deliveryEvents = pgTable("delivery_events", {
  id: serial().primaryKey(),
  orderId: integer().notNull(),
  status: text().notNull(),
  note: text(),
  actorType: text().notNull(),
  actorId: integer(),
  createdAt: createdAt(),
});

export const outletCommissions = pgTable(
  "outlet_commissions",
  {
    id: serial().primaryKey(),
    orderId: integer().notNull(),
    outletId: integer().notNull(),
    role: text().notNull(),
    amountPaise: money().notNull(),
    ledgerEntryId: bigint({ mode: "number" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.orderId, t.outletId)],
);

/* ------------------------------------------------------------------ */
/* Settings, content, terms                                             */
/* ------------------------------------------------------------------ */

export const planSettings = pgTable(
  "plan_settings",
  {
    id: serial().primaryKey(),
    key: text().notNull(),
    value: jsonb().notNull(),
    effectiveFrom: day().notNull(),
    note: text(),
    createdByAdminId: integer(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.key, t.effectiveFrom)],
);

export const termsVersions = pgTable("terms_versions", {
  id: serial().primaryKey(),
  version: integer().notNull().unique(),
  bodyEn: text().notNull(),
  bodyHi: text().notNull(),
  bodyGu: text().notNull(),
  publishedAt: ts().notNull(),
  createdByAdminId: integer(),
});

export const termsAcceptances = pgTable("terms_acceptances", {
  id: serial().primaryKey(),
  memberId: integer().notNull(),
  version: integer().notNull(),
  acceptedAt: ts().notNull(),
  ip: text(),
});

export const cmsPages = pgTable(
  "cms_pages",
  {
    id: serial().primaryKey(),
    slug: text().notNull(),
    locale: text().notNull(),
    title: text().notNull(),
    body: text().notNull(),
    updatedAt: createdAt(),
    updatedByAdminId: integer(),
  },
  (t) => [uniqueIndex().on(t.slug, t.locale)],
);

export const announcements = pgTable("announcements", {
  id: serial().primaryKey(),
  title: jsonb().$type<I18nText>().notNull(),
  body: jsonb().$type<I18nText>().notNull(),
  active: boolean().notNull().default(true),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Notifications, messages, auth                                        */
/* ------------------------------------------------------------------ */

export const notifications = pgTable(
  "notifications",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    ownerType: actorType().notNull(),
    ownerId: integer().notNull(),
    kind: text().notNull(),
    title: text().notNull(),
    body: text().notNull(),
    link: text(),
    dedupeKey: text().unique(),
    readAt: ts(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.ownerType, t.ownerId, t.createdAt)],
);

export const outboxMessages = pgTable(
  "outbox_messages",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    channel: text().notNull(),
    toAddress: text().notNull(),
    subject: text(),
    body: text().notNull(),
    /** Message kind (OTP, BOOKING_CONFIRMED, ...) so the SMS provider can use the matching DLT template. */
    template: text(),
    vars: jsonb().$type<Record<string, string | number>>(),
    locale: text(),
    status: text().notNull().default("QUEUED"),
    error: text(),
    providerRef: text(),
    createdAt: createdAt(),
    sentAt: ts(),
  },
  (t) => [index().on(t.status)],
);

export const otpCodes = pgTable(
  "otp_codes",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    purpose: text().notNull(),
    target: text().notNull(),
    codeHash: text().notNull(),
    payload: jsonb(),
    expiresAt: ts().notNull(),
    attempts: integer().notNull().default(0),
    consumedAt: ts(),
    ip: text(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.target, t.createdAt), index().on(t.ip, t.createdAt)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: text().primaryKey(),
    actorType: actorType().notNull(),
    actorId: integer().notNull(),
    stage: text().notNull().default("ACTIVE"),
    readOnly: boolean().notNull().default(false),
    impersonatorAdminId: integer(),
    createdAt: createdAt(),
    expiresAt: ts().notNull(),
    lastSeenAt: ts().notNull(),
    ip: text(),
    userAgent: text(),
  },
  (t) => [index().on(t.actorType, t.actorId)],
);

export const adminUsers = pgTable("admin_users", {
  id: serial().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  passwordHash: text().notNull(),
  role: adminRole().notNull(),
  totpSecretEnc: text(),
  totpEnabled: boolean().notNull().default(false),
  failedAttempts: integer().notNull().default(0),
  lockedUntil: ts(),
  ipAllowlist: text(),
  active: boolean().notNull().default(true),
  createdAt: createdAt(),
  lastLoginAt: ts(),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    adminId: integer(),
    action: text().notNull(),
    entityType: text().notNull(),
    entityId: text(),
    before: jsonb(),
    after: jsonb(),
    ip: text(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.entityType, t.entityId), index().on(t.createdAt)],
);

export const tickets = pgTable(
  "tickets",
  {
    id: serial().primaryKey(),
    ticketNo: text().notNull().unique(),
    ownerType: actorType().notNull(),
    ownerId: integer().notNull(),
    subject: text().notNull(),
    category: text().notNull(),
    status: ticketStatus().notNull().default("OPEN"),
    priority: text().notNull().default("NORMAL"),
    assignedAdminId: integer(),
    ackDueAt: ts().notNull(),
    resolveDueAt: ts().notNull(),
    acknowledgedAt: ts(),
    resolvedAt: ts(),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  (t) => [index().on(t.ownerType, t.ownerId), index().on(t.status)],
);

export const ticketMessages = pgTable("ticket_messages", {
  id: serial().primaryKey(),
  ticketId: integer().notNull(),
  authorType: actorType().notNull(),
  authorId: integer().notNull(),
  body: text().notNull(),
  fileId: uuid(),
  createdAt: createdAt(),
});

export const appState = pgTable("app_state", {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  updatedAt: createdAt(),
});
