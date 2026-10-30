CREATE TYPE "public"."actor_type" AS ENUM('MEMBER', 'OUTLET', 'ADMIN');--> statement-breakpoint
CREATE TYPE "public"."admin_role" AS ENUM('SUPER_ADMIN', 'FINANCE', 'OPERATIONS', 'SUPPORT');--> statement-breakpoint
CREATE TYPE "public"."award_status" AS ENUM('CREDITED', 'PENDING_FULFILMENT', 'DISPATCHED', 'DELIVERED');--> statement-breakpoint
CREATE TYPE "public"."booking_status" AS ENUM('PENDING_PAYMENT', 'COOLING_OFF', 'LOCKED', 'ACHIEVED', 'FULLY_PAID', 'DELIVERED', 'CANCELLED', 'LAPSED', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."closing_status" AS ENUM('RUNNING', 'COMPLETED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."delivery_status" AS ENUM('CREATED', 'ASSIGNED', 'VEHICLE_ALLOCATED', 'RTO_IN_PROGRESS', 'READY', 'DELIVERED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."kyc_status" AS ENUM('NOT_SUBMITTED', 'PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."ledger_type" AS ENUM('MATCHING', 'SPILL', 'AWARD', 'OUTLET_COMMISSION', 'REFUND', 'TDS', 'ADMIN_CHARGE', 'PAYOUT', 'PAYOUT_REVERSAL', 'ADJUSTMENT');--> statement-breakpoint
CREATE TYPE "public"."member_status" AS ENUM('FREE', 'ACTIVE', 'LAPSED', 'DEACTIVATED');--> statement-breakpoint
CREATE TYPE "public"."outlet_status" AS ENUM('APPLIED', 'APPROVED', 'ACTIVE', 'REJECTED', 'SUSPENDED');--> statement-breakpoint
CREATE TYPE "public"."outlet_type" AS ENUM('WAREHOUSE', 'SMART', 'EASY');--> statement-breakpoint
CREATE TYPE "public"."owner_type" AS ENUM('MEMBER', 'OUTLET');--> statement-breakpoint
CREATE TYPE "public"."payment_kind" AS ENUM('BOOKING', 'BALANCE');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('GATEWAY', 'DEMO', 'OFFLINE', 'PIN', 'OUTLET');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('CREATED', 'PENDING_APPROVAL', 'CONFIRMED', 'REJECTED', 'FAILED', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."payout_batch_status" AS ENUM('OPEN', 'EXPORTED', 'COMPLETED');--> statement-breakpoint
CREATE TYPE "public"."payout_line_status" AS ENUM('PENDING', 'HELD', 'EXPORTED', 'PAID', 'FAILED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."pin_status" AS ENUM('UNUSED', 'ASSIGNED', 'USED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."refund_status" AS ENUM('PENDING', 'PROCESSED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."team" AS ENUM('A', 'B');--> statement-breakpoint
CREATE TYPE "public"."ticket_status" AS ENUM('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');--> statement-breakpoint
CREATE TYPE "public"."vehicle_status" AS ENUM('IN_TRANSIT', 'IN_STOCK', 'ALLOCATED', 'DELIVERED');--> statement-breakpoint
CREATE TABLE "activation_pins" (
	"id" serial PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"code_enc" text NOT NULL,
	"last4" text NOT NULL,
	"batch_no" text NOT NULL,
	"value_paise" bigint NOT NULL,
	"outlet_id" integer,
	"status" "pin_status" DEFAULT 'UNUSED' NOT NULL,
	"sold_to_mobile" text,
	"sold_at" timestamp with time zone,
	"used_by_member_id" integer,
	"used_at" timestamp with time zone,
	"payment_id" integer,
	"created_by_admin_id" integer,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "activation_pins_codeHash_unique" UNIQUE("code_hash")
);
--> statement-breakpoint
CREATE TABLE "admin_users" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" "admin_role" NOT NULL,
	"totp_secret_enc" text,
	"totp_enabled" boolean DEFAULT false NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"ip_allowlist" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_login_at" timestamp with time zone,
	CONSTRAINT "admin_users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" jsonb NOT NULL,
	"body" jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_state" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"admin_id" integer,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text,
	"before" jsonb,
	"after" jsonb,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "binary_nodes" (
	"member_id" integer PRIMARY KEY NOT NULL,
	"parent_id" integer,
	"position" char(1),
	"depth" integer NOT NULL,
	"left_spine_top" integer NOT NULL,
	"right_spine_top" integer NOT NULL,
	"left_tail" integer,
	"right_tail" integer,
	"placed_at" timestamp with time zone NOT NULL,
	"counted_at" timestamp with time zone,
	"counted_date" date
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" serial PRIMARY KEY NOT NULL,
	"booking_no" text NOT NULL,
	"member_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"colour_pref" text,
	"status" "booking_status" DEFAULT 'PENDING_PAYMENT' NOT NULL,
	"price_paise" bigint NOT NULL,
	"booking_amount_paise" bigint NOT NULL,
	"paid_paise" bigint DEFAULT 0 NOT NULL,
	"waived_paise" bigint DEFAULT 0 NOT NULL,
	"confirmed_at" timestamp with time zone,
	"cooling_off_ends_at" timestamp with time zone,
	"locked_at" timestamp with time zone,
	"deadline_at" timestamp with time zone,
	"extended_until" timestamp with time zone,
	"extension_granted_at" timestamp with time zone,
	"extension_granted_by" integer,
	"achieved_at" timestamp with time zone,
	"fully_paid_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"lapsed_at" timestamp with time zone,
	"refunded_at" timestamp with time zone,
	"cancel_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_bookingNo_unique" UNIQUE("booking_no")
);
--> statement-breakpoint
CREATE TABLE "closing_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_date" date NOT NULL,
	"status" "closing_status" NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"error" text,
	"summary" jsonb,
	"attempts" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "closing_runs_businessDate_unique" UNIQUE("business_date")
);
--> statement-breakpoint
CREATE TABLE "cms_pages" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"locale" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_admin_id" integer
);
--> statement-breakpoint
CREATE TABLE "daily_member_closing" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"member_id" integer NOT NULL,
	"business_date" date NOT NULL,
	"left_new" integer DEFAULT 0 NOT NULL,
	"right_new" integer DEFAULT 0 NOT NULL,
	"pairs_formed" integer DEFAULT 0 NOT NULL,
	"pairs_paid" integer DEFAULT 0 NOT NULL,
	"pairs_flushed" integer DEFAULT 0 NOT NULL,
	"pairs_forfeited" integer DEFAULT 0 NOT NULL,
	"matching_paise" bigint DEFAULT 0 NOT NULL,
	"spill_paise" bigint DEFAULT 0 NOT NULL,
	"carry_left_after" integer DEFAULT 0 NOT NULL,
	"carry_right_after" integer DEFAULT 0 NOT NULL,
	"left_total_after" integer DEFAULT 0 NOT NULL,
	"right_total_after" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delivery_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_id" integer NOT NULL,
	"status" text NOT NULL,
	"note" text,
	"actor_type" text NOT NULL,
	"actor_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delivery_orders" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_no" text NOT NULL,
	"booking_id" integer NOT NULL,
	"member_id" integer NOT NULL,
	"outlet_id" integer,
	"source" text NOT NULL,
	"type" text DEFAULT 'PICKUP' NOT NULL,
	"status" "delivery_status" DEFAULT 'CREATED' NOT NULL,
	"vehicle_id" integer,
	"colour_final" text,
	"due_at" timestamp with time zone,
	"assigned_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"otp_hash" text,
	"otp_expires_at" timestamp with time zone,
	"handover_photo_file_id" uuid,
	"delivery_note_file_id" uuid,
	"invoice_file_id" uuid,
	"cancel_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_orders_orderNo_unique" UNIQUE("order_no"),
	CONSTRAINT "delivery_orders_bookingId_unique" UNIQUE("booking_id")
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_type" text NOT NULL,
	"owner_id" integer,
	"purpose" text NOT NULL,
	"storage_key" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"original_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kyc_records" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_type" "owner_type" NOT NULL,
	"owner_id" integer NOT NULL,
	"pan_number" text,
	"pan_file_id" uuid,
	"aadhaar_enc" text,
	"aadhaar_last4" text,
	"aadhaar_front_file_id" uuid,
	"aadhaar_back_file_id" uuid,
	"bank_account_enc" text,
	"bank_account_last4" text,
	"ifsc" text,
	"bank_holder_name" text,
	"bank_name" text,
	"cheque_file_id" uuid,
	"gstin" text,
	"penny_drop_status" text DEFAULT 'NOT_RUN' NOT NULL,
	"penny_drop_ref" text,
	"penny_drop_name" text,
	"name_match" boolean,
	"status" "kyc_status" DEFAULT 'NOT_SUBMITTED' NOT NULL,
	"reject_reason" text,
	"submitted_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"reviewed_by_admin_id" integer,
	"bank_changed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"owner_type" "owner_type" NOT NULL,
	"owner_id" integer NOT NULL,
	"type" "ledger_type" NOT NULL,
	"amount_paise" bigint NOT NULL,
	"taxable" boolean DEFAULT false NOT NULL,
	"ref_type" text,
	"ref_id" text,
	"business_date" date NOT NULL,
	"note" text,
	"idempotency_key" text NOT NULL,
	"created_by_admin_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_entries_idempotencyKey_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "leg_stats" (
	"member_id" integer PRIMARY KEY NOT NULL,
	"left_total" integer DEFAULT 0 NOT NULL,
	"right_total" integer DEFAULT 0 NOT NULL,
	"left_carry" integer DEFAULT 0 NOT NULL,
	"right_carry" integer DEFAULT 0 NOT NULL,
	"directs_left" integer DEFAULT 0 NOT NULL,
	"directs_right" integer DEFAULT 0 NOT NULL,
	"first_pair_done" boolean DEFAULT false NOT NULL,
	"qualified_at" timestamp with time zone,
	"lifetime_pairs" integer DEFAULT 0 NOT NULL,
	"lifetime_matching_paise" bigint DEFAULT 0 NOT NULL,
	"last_closing_date" date
);
--> statement-breakpoint
CREATE TABLE "member_awards" (
	"id" serial PRIMARY KEY NOT NULL,
	"member_id" integer NOT NULL,
	"level" integer NOT NULL,
	"left_req" integer NOT NULL,
	"right_req" integer NOT NULL,
	"reward_paise" bigint NOT NULL,
	"is_physical" boolean DEFAULT false NOT NULL,
	"reward_label" text,
	"achieved_on" date NOT NULL,
	"status" "award_status" NOT NULL,
	"ledger_entry_id" bigint,
	"fulfilled_at" timestamp with time zone,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"mobile" text NOT NULL,
	"email" text,
	"pan" text NOT NULL,
	"dob" date,
	"address" text,
	"city" text,
	"district" text,
	"state" text,
	"pincode" text,
	"nominee_name" text,
	"nominee_relation" text,
	"status" "member_status" DEFAULT 'FREE' NOT NULL,
	"is_company" boolean DEFAULT false NOT NULL,
	"is_blocked" boolean DEFAULT false NOT NULL,
	"block_reason" text,
	"sponsor_id" integer,
	"sponsor_team" "team",
	"original_sponsor_id" integer,
	"sponsor_reassigned_at" timestamp with time zone,
	"default_team" "team" DEFAULT 'A' NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	"marketing_consent" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "members_code_unique" UNIQUE("code"),
	CONSTRAINT "members_mobile_unique" UNIQUE("mobile"),
	CONSTRAINT "members_pan_unique" UNIQUE("pan")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"owner_type" "actor_type" NOT NULL,
	"owner_id" integer NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"link" text,
	"dedupe_key" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_dedupeKey_unique" UNIQUE("dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "otp_codes" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"purpose" text NOT NULL,
	"target" text NOT NULL,
	"code_hash" text NOT NULL,
	"payload" jsonb,
	"expires_at" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"consumed_at" timestamp with time zone,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outbox_messages" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"channel" text NOT NULL,
	"to_address" text NOT NULL,
	"subject" text,
	"body" text NOT NULL,
	"status" text DEFAULT 'QUEUED' NOT NULL,
	"error" text,
	"provider_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "outlet_commissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_id" integer NOT NULL,
	"outlet_id" integer NOT NULL,
	"role" text NOT NULL,
	"amount_paise" bigint NOT NULL,
	"ledger_entry_id" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outlet_pincodes" (
	"outlet_id" integer NOT NULL,
	"pincode" text NOT NULL,
	CONSTRAINT "outlet_pincodes_outlet_id_pincode_pk" PRIMARY KEY("outlet_id","pincode")
);
--> statement-breakpoint
CREATE TABLE "outlets" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"type" "outlet_type" NOT NULL,
	"parent_outlet_id" integer,
	"business_name" text NOT NULL,
	"owner_name" text NOT NULL,
	"mobile" text NOT NULL,
	"email" text,
	"pan" text,
	"gstin" text,
	"address" text NOT NULL,
	"city" text NOT NULL,
	"district" text NOT NULL,
	"state" text NOT NULL,
	"pincode" text NOT NULL,
	"area_sqft" integer,
	"has_mechanic" boolean DEFAULT false NOT NULL,
	"has_furniture" boolean DEFAULT false NOT NULL,
	"has_pc" boolean DEFAULT false NOT NULL,
	"photo_file_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"preferred_parent" text,
	"status" "outlet_status" DEFAULT 'APPLIED' NOT NULL,
	"investment_paise" bigint,
	"investment_mode" text,
	"investment_ref" text,
	"investment_date" date,
	"onboarding" jsonb DEFAULT '{"boardFlex":false,"brochures":false,"training":false,"tools":false,"rtoSupport":false}'::jsonb NOT NULL,
	"reject_reason" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_at" timestamp with time zone,
	"activated_at" timestamp with time zone,
	CONSTRAINT "outlets_code_unique" UNIQUE("code"),
	CONSTRAINT "outlets_mobile_unique" UNIQUE("mobile")
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"receipt_no" text,
	"booking_id" integer NOT NULL,
	"member_id" integer NOT NULL,
	"kind" "payment_kind" NOT NULL,
	"method" "payment_method" NOT NULL,
	"amount_paise" bigint NOT NULL,
	"status" "payment_status" DEFAULT 'CREATED' NOT NULL,
	"gateway_order_id" text,
	"gateway_payment_id" text,
	"utr" text,
	"proof_file_id" uuid,
	"pin_id" integer,
	"outlet_id" integer,
	"notes" text,
	"approved_by_admin_id" integer,
	"approved_at" timestamp with time zone,
	"reject_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	CONSTRAINT "payments_receiptNo_unique" UNIQUE("receipt_no"),
	CONSTRAINT "payments_gatewayPaymentId_unique" UNIQUE("gateway_payment_id")
);
--> statement-breakpoint
CREATE TABLE "payout_batches" (
	"id" serial PRIMARY KEY NOT NULL,
	"week_start" date NOT NULL,
	"week_end" date NOT NULL,
	"status" "payout_batch_status" DEFAULT 'OPEN' NOT NULL,
	"totals" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"exported_at" timestamp with time zone,
	"exported_by_admin_id" integer,
	"completed_at" timestamp with time zone,
	CONSTRAINT "payout_batches_weekStart_unique" UNIQUE("week_start")
);
--> statement-breakpoint
CREATE TABLE "payout_lines" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_id" integer NOT NULL,
	"owner_type" "owner_type" NOT NULL,
	"owner_id" integer NOT NULL,
	"gross_paise" bigint NOT NULL,
	"tds_paise" bigint DEFAULT 0 NOT NULL,
	"charge_paise" bigint DEFAULT 0 NOT NULL,
	"net_paise" bigint NOT NULL,
	"status" "payout_line_status" DEFAULT 'PENDING' NOT NULL,
	"hold_reason" text,
	"utr" text,
	"paid_at" timestamp with time zone,
	"failure_reason" text,
	"beneficiary_name" text NOT NULL,
	"bank_account_enc" text NOT NULL,
	"bank_account_last4" text NOT NULL,
	"ifsc" text NOT NULL,
	"ledger_entry_id" bigint,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "placement_queue" (
	"member_id" integer PRIMARY KEY NOT NULL,
	"booking_id" integer NOT NULL,
	"sponsor_id" integer NOT NULL,
	"team" "team" NOT NULL,
	"locked_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'WAITING' NOT NULL,
	"placed_at" timestamp with time zone,
	"reassigned_from" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"value" jsonb NOT NULL,
	"effective_from" date NOT NULL,
	"note" text,
	"created_by_admin_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"tagline" jsonb DEFAULT '{"en":""}'::jsonb NOT NULL,
	"description" jsonb DEFAULT '{"en":""}'::jsonb NOT NULL,
	"specs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"colours" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"images" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"price_paise" bigint NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "refunds" (
	"id" serial PRIMARY KEY NOT NULL,
	"booking_id" integer NOT NULL,
	"member_id" integer NOT NULL,
	"payment_id" integer,
	"amount_paise" bigint NOT NULL,
	"reason" text NOT NULL,
	"method" text NOT NULL,
	"status" "refund_status" DEFAULT 'PENDING' NOT NULL,
	"gateway_refund_id" text,
	"reference" text,
	"note" text,
	"processed_by_admin_id" integer,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scooter_achievements" (
	"id" serial PRIMARY KEY NOT NULL,
	"member_id" integer NOT NULL,
	"booking_id" integer NOT NULL,
	"achieved_on" date NOT NULL,
	"direct_count" integer NOT NULL,
	"waived_paise" bigint NOT NULL,
	"refund_paise" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scooter_achievements_memberId_unique" UNIQUE("member_id")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_type" "actor_type" NOT NULL,
	"actor_id" integer NOT NULL,
	"stage" text DEFAULT 'ACTIVE' NOT NULL,
	"read_only" boolean DEFAULT false NOT NULL,
	"impersonator_admin_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"ip" text,
	"user_agent" text
);
--> statement-breakpoint
CREATE TABLE "spill_details" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"sponsor_id" integer NOT NULL,
	"from_member_id" integer NOT NULL,
	"business_date" date NOT NULL,
	"base_paise" bigint NOT NULL,
	"spill_paise" bigint NOT NULL,
	"percent_bp" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_transfers" (
	"id" serial PRIMARY KEY NOT NULL,
	"vehicle_id" integer NOT NULL,
	"from_outlet_id" integer,
	"to_outlet_id" integer NOT NULL,
	"status" text DEFAULT 'DISPATCHED' NOT NULL,
	"note" text,
	"dispatched_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "terms_acceptances" (
	"id" serial PRIMARY KEY NOT NULL,
	"member_id" integer NOT NULL,
	"version" integer NOT NULL,
	"accepted_at" timestamp with time zone NOT NULL,
	"ip" text
);
--> statement-breakpoint
CREATE TABLE "terms_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"version" integer NOT NULL,
	"body_en" text NOT NULL,
	"body_hi" text NOT NULL,
	"body_gu" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"created_by_admin_id" integer,
	CONSTRAINT "terms_versions_version_unique" UNIQUE("version")
);
--> statement-breakpoint
CREATE TABLE "ticket_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"ticket_id" integer NOT NULL,
	"author_type" "actor_type" NOT NULL,
	"author_id" integer NOT NULL,
	"body" text NOT NULL,
	"file_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tickets" (
	"id" serial PRIMARY KEY NOT NULL,
	"ticket_no" text NOT NULL,
	"owner_type" "actor_type" NOT NULL,
	"owner_id" integer NOT NULL,
	"subject" text NOT NULL,
	"category" text NOT NULL,
	"status" "ticket_status" DEFAULT 'OPEN' NOT NULL,
	"priority" text DEFAULT 'NORMAL' NOT NULL,
	"assigned_admin_id" integer,
	"ack_due_at" timestamp with time zone NOT NULL,
	"resolve_due_at" timestamp with time zone NOT NULL,
	"acknowledged_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tickets_ticketNo_unique" UNIQUE("ticket_no")
);
--> statement-breakpoint
CREATE TABLE "vehicles" (
	"id" serial PRIMARY KEY NOT NULL,
	"chassis_no" text NOT NULL,
	"motor_no" text NOT NULL,
	"battery_serial" text NOT NULL,
	"product_id" integer NOT NULL,
	"colour" text NOT NULL,
	"outlet_id" integer,
	"status" "vehicle_status" DEFAULT 'IN_STOCK' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vehicles_chassisNo_unique" UNIQUE("chassis_no")
);
--> statement-breakpoint
ALTER TABLE "binary_nodes" ADD CONSTRAINT "binary_nodes_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leg_stats" ADD CONSTRAINT "leg_stats_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_sponsor_id_members_id_fk" FOREIGN KEY ("sponsor_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outlet_pincodes" ADD CONSTRAINT "outlet_pincodes_outlet_id_outlets_id_fk" FOREIGN KEY ("outlet_id") REFERENCES "public"."outlets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outlets" ADD CONSTRAINT "outlets_parent_outlet_id_outlets_id_fk" FOREIGN KEY ("parent_outlet_id") REFERENCES "public"."outlets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_lines" ADD CONSTRAINT "payout_lines_batch_id_payout_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."payout_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_queue" ADD CONSTRAINT "placement_queue_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activation_pins_outlet_id_status_index" ON "activation_pins" USING btree ("outlet_id","status");--> statement-breakpoint
CREATE INDEX "audit_logs_entity_type_entity_id_index" ON "audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_index" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "binary_nodes_parent_position" ON "binary_nodes" USING btree ("parent_id","position");--> statement-breakpoint
CREATE INDEX "binary_nodes_counted_date_index" ON "binary_nodes" USING btree ("counted_date");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_one_live_per_member" ON "bookings" USING btree ("member_id") WHERE status not in ('CANCELLED', 'REFUNDED');--> statement-breakpoint
CREATE INDEX "bookings_status_index" ON "bookings" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "cms_pages_slug_locale_index" ON "cms_pages" USING btree ("slug","locale");--> statement-breakpoint
CREATE UNIQUE INDEX "daily_member_closing_member_id_business_date_index" ON "daily_member_closing" USING btree ("member_id","business_date");--> statement-breakpoint
CREATE INDEX "daily_member_closing_business_date_index" ON "daily_member_closing" USING btree ("business_date");--> statement-breakpoint
CREATE INDEX "delivery_orders_outlet_id_status_index" ON "delivery_orders" USING btree ("outlet_id","status");--> statement-breakpoint
CREATE INDEX "delivery_orders_status_index" ON "delivery_orders" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "kyc_records_owner_type_owner_id_index" ON "kyc_records" USING btree ("owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "kyc_records_status_index" ON "kyc_records" USING btree ("status");--> statement-breakpoint
CREATE INDEX "ledger_entries_owner_type_owner_id_created_at_index" ON "ledger_entries" USING btree ("owner_type","owner_id","created_at");--> statement-breakpoint
CREATE INDEX "ledger_entries_business_date_type_index" ON "ledger_entries" USING btree ("business_date","type");--> statement-breakpoint
CREATE UNIQUE INDEX "member_awards_member_id_level_index" ON "member_awards" USING btree ("member_id","level");--> statement-breakpoint
CREATE INDEX "members_sponsor_id_index" ON "members" USING btree ("sponsor_id");--> statement-breakpoint
CREATE INDEX "members_status_index" ON "members" USING btree ("status");--> statement-breakpoint
CREATE INDEX "notifications_owner_type_owner_id_created_at_index" ON "notifications" USING btree ("owner_type","owner_id","created_at");--> statement-breakpoint
CREATE INDEX "otp_codes_target_created_at_index" ON "otp_codes" USING btree ("target","created_at");--> statement-breakpoint
CREATE INDEX "otp_codes_ip_created_at_index" ON "otp_codes" USING btree ("ip","created_at");--> statement-breakpoint
CREATE INDEX "outbox_messages_status_index" ON "outbox_messages" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "outlet_commissions_order_id_outlet_id_index" ON "outlet_commissions" USING btree ("order_id","outlet_id");--> statement-breakpoint
CREATE INDEX "outlet_pincodes_pincode_index" ON "outlet_pincodes" USING btree ("pincode");--> statement-breakpoint
CREATE INDEX "outlets_status_index" ON "outlets" USING btree ("status");--> statement-breakpoint
CREATE INDEX "outlets_district_index" ON "outlets" USING btree ("district");--> statement-breakpoint
CREATE INDEX "outlets_state_index" ON "outlets" USING btree ("state");--> statement-breakpoint
CREATE INDEX "payments_booking_id_index" ON "payments" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "payments_status_index" ON "payments" USING btree ("status");--> statement-breakpoint
CREATE INDEX "payments_gateway_order_id_index" ON "payments" USING btree ("gateway_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payout_lines_batch_id_owner_type_owner_id_index" ON "payout_lines" USING btree ("batch_id","owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "payout_lines_owner_type_owner_id_index" ON "payout_lines" USING btree ("owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "placement_queue_status_locked_at_index" ON "placement_queue" USING btree ("status","locked_at");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_settings_key_effective_from_index" ON "plan_settings" USING btree ("key","effective_from");--> statement-breakpoint
CREATE INDEX "refunds_status_index" ON "refunds" USING btree ("status");--> statement-breakpoint
CREATE INDEX "sessions_actor_type_actor_id_index" ON "sessions" USING btree ("actor_type","actor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "spill_details_from_member_id_business_date_index" ON "spill_details" USING btree ("from_member_id","business_date");--> statement-breakpoint
CREATE INDEX "spill_details_sponsor_id_business_date_index" ON "spill_details" USING btree ("sponsor_id","business_date");--> statement-breakpoint
CREATE INDEX "tickets_owner_type_owner_id_index" ON "tickets" USING btree ("owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "tickets_status_index" ON "tickets" USING btree ("status");--> statement-breakpoint
CREATE INDEX "vehicles_outlet_id_status_index" ON "vehicles" USING btree ("outlet_id","status");