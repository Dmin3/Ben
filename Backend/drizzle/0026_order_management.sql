CREATE TABLE "order_management" (
	"order_id" uuid PRIMARY KEY NOT NULL,
	"revision" integer NOT NULL,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD COLUMN "due_date" date;--> statement-breakpoint
ALTER TABLE "order_files" ADD COLUMN "uploaded_by" text DEFAULT 'CUSTOMER' NOT NULL;--> statement-breakpoint
ALTER TABLE "order_files" ADD COLUMN "category" text DEFAULT 'REQUEST' NOT NULL;--> statement-breakpoint
ALTER TABLE "order_files" ADD COLUMN "visible" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "order_files" ADD COLUMN "current" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "order_files" ADD COLUMN "replaces_id" uuid;--> statement-breakpoint
ALTER TABLE "order_files" ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "order_management" ADD CONSTRAINT "order_management_order_id_work_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."work_orders"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE OR REPLACE VIEW order_detail_payloads AS
SELECT order_id, due_date, internal_code, factory, quantities,
 jsonb_strip_nulls(jsonb_build_object('destination',destination,'shipping',shipping,'memo',memo,'internalCode',internal_code,
 'factory',factory,'inspection',inspection,'category',category,'dueDate',due_date,'process',process,
 'oemProductId',requested_oem_id,'quantities',quantities)) AS details
FROM production_orders
UNION ALL
SELECT order_id,due_date,internal_code,factory,quantities,
 jsonb_strip_nulls(jsonb_build_object('destination',destination,'shipping',shipping,'memo',memo,'internalCode',internal_code,
 'factory',factory,'inspection',inspection,'category',category,'dueDate',due_date,'process',process,
 'supplier',supplier,'trackingNumber',tracking_number,'boxes',boxes,'weightKg',weight_kg,'cbm',cbm,'quantities',quantities))
FROM logistics_orders
UNION ALL
SELECT id,due_date,NULL,NULL,NULL,jsonb_build_object('dueDate',due_date,'shipping',shipping_method,'totalCny',total::text)
FROM purchase_orders;
