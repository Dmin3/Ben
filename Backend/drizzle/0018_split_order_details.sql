CREATE TABLE "logistics_orders" (
	"order_id" uuid PRIMARY KEY NOT NULL,
	"destination" text NOT NULL,
	"shipping" text NOT NULL,
	"memo" text,
	"internal_code" text,
	"factory" text,
	"inspection" text,
	"supplier" text,
	"category" text,
	"process" text,
	"tracking_number" text,
	"boxes" integer,
	"weight_kg" double precision,
	"cbm" double precision,
	"due_date" date,
	"quantities" jsonb
);
--> statement-breakpoint
CREATE TABLE "production_orders" (
	"order_id" uuid PRIMARY KEY NOT NULL,
	"destination" text NOT NULL,
	"shipping" text NOT NULL,
	"memo" text,
	"internal_code" text,
	"factory" text,
	"inspection" text,
	"category" text NOT NULL,
	"due_date" date NOT NULL,
	"process" text NOT NULL,
	"requested_oem_id" uuid,
	"quantities" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "logistics_orders" ADD CONSTRAINT "logistics_orders_order_id_work_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."work_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_orders" ADD CONSTRAINT "production_orders_order_id_work_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."work_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO production_orders(order_id,destination,shipping,memo,internal_code,factory,inspection,category,due_date,process,requested_oem_id,quantities)
SELECT id,details->>'destination',details->>'shipping',details->>'memo',details->>'internalCode',details->>'factory',
 details->>'inspection',details->>'category',(details->>'dueDate')::date,details->>'process',(details->>'oemProductId')::uuid,details->'quantities'
FROM work_orders WHERE kind='production';
--> statement-breakpoint
INSERT INTO logistics_orders(order_id,destination,shipping,memo,internal_code,factory,inspection,supplier,category,process,tracking_number,boxes,weight_kg,cbm,due_date,quantities)
SELECT id,details->>'destination',details->>'shipping',details->>'memo',details->>'internalCode',details->>'factory',
 details->>'inspection',details->>'supplier',details->>'category',details->>'process',details->>'trackingNumber',
 (details->>'boxes')::integer,(details->>'weightKg')::double precision,(details->>'cbm')::double precision,
 (details->>'dueDate')::date,details->'quantities'
FROM work_orders WHERE kind='logistics';
--> statement-breakpoint
-- Read-only compatibility projection. No second copy of the submitted fields.
CREATE VIEW order_detail_payloads AS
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
SELECT id,NULL,NULL,NULL,NULL,jsonb_build_object('shipping',shipping_method,'totalCny',total::text)
FROM purchase_orders;
--> statement-breakpoint
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM work_orders w LEFT JOIN order_detail_payloads d ON d.order_id=w.id
            WHERE d.details IS DISTINCT FROM w.details)
 THEN RAISE EXCEPTION 'Order detail migration mismatch'; END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "work_orders" DROP COLUMN "details";