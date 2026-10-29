ALTER TABLE "delivery_orders" ADD COLUMN "otp_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "refunds" ADD COLUMN "attempted_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "payments_offline_utr_unique" ON "payments" USING btree ("utr") WHERE method = 'OFFLINE' and status in ('PENDING_APPROVAL', 'CONFIRMED', 'REFUNDED');--> statement-breakpoint
CREATE UNIQUE INDEX "payments_outlet_ref_unique" ON "payments" USING btree ("outlet_id","utr") WHERE method = 'OUTLET' and status in ('PENDING_APPROVAL', 'CONFIRMED', 'REFUNDED');