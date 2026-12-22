ALTER TABLE "deposit_alerts" ADD COLUMN "direction" text;--> statement-breakpoint
ALTER TABLE "deposit_alerts" ADD COLUMN "amount" numeric(18, 2);--> statement-breakpoint
ALTER TABLE "purchase_product_images" ADD COLUMN "thumbnail_key" text;--> statement-breakpoint
ALTER TABLE "oem_photos" ADD COLUMN "thumbnail_key" text;--> statement-breakpoint
ALTER TABLE "order_events" ADD COLUMN "prior_due_date" date;