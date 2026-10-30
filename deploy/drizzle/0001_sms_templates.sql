ALTER TABLE "outbox_messages" ADD COLUMN "template" text;--> statement-breakpoint
ALTER TABLE "outbox_messages" ADD COLUMN "vars" jsonb;--> statement-breakpoint
ALTER TABLE "outbox_messages" ADD COLUMN "locale" text;