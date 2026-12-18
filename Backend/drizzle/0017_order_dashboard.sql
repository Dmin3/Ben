ALTER TABLE "order_events" ADD COLUMN "ship_date" date;--> statement-breakpoint
ALTER TABLE "order_events" ADD COLUMN "qc_requested" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "work_orders" ADD COLUMN "ship_date" date;--> statement-breakpoint
ALTER TABLE "work_orders" ADD COLUMN "qc_requested" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "order_event_time" ON "order_events" USING btree ("created_at","id");