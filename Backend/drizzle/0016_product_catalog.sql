CREATE TABLE "oem_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"object_key" text NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "oem_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"factory_id" uuid,
	"origin" text DEFAULT 'manual' NOT NULL,
	"unit_price" numeric(18, 2),
	"moq" integer,
	"moq_unit" text DEFAULT 'pcs' NOT NULL,
	"avg_lead_days" integer,
	"quality" text,
	"quality_memo" text,
	"visible" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "purchase_product_identity";--> statement-breakpoint
DROP INDEX "purchase_variant_identity";--> statement-breakpoint
ALTER TABLE "purchase_products" ADD COLUMN "account_id" uuid;--> statement-breakpoint
ALTER TABLE "purchase_products" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "purchase_products" ADD COLUMN "product_name" text;--> statement-breakpoint
ALTER TABLE "purchase_products" ADD COLUMN "source" text DEFAULT 'market' NOT NULL;--> statement-breakpoint
ALTER TABLE "purchase_products" ADD COLUMN "product_url" text;--> statement-breakpoint
ALTER TABLE "purchase_products" ADD COLUMN "sale_unit" text DEFAULT 'pcs' NOT NULL;--> statement-breakpoint
ALTER TABLE "purchase_products" ADD COLUMN "box_quantity" integer;--> statement-breakpoint
ALTER TABLE "purchase_products" ADD COLUMN "sold_out" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "purchase_products" ADD COLUMN "shop_memo" text;--> statement-breakpoint
ALTER TABLE "purchase_products" ADD COLUMN "option_groups" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "purchase_product_variants" ADD COLUMN "options" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "purchase_product_variants" ADD COLUMN "option_key" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "work_orders" ADD COLUMN "oem_product_id" uuid;--> statement-breakpoint
ALTER TABLE "oem_photos" ADD CONSTRAINT "oem_photos_product_id_oem_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."oem_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oem_products" ADD CONSTRAINT "oem_products_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oem_products" ADD CONSTRAINT "oem_products_factory_id_factories_id_fk" FOREIGN KEY ("factory_id") REFERENCES "public"."factories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "oem_customer" ON "oem_products" USING btree ("account_id");--> statement-breakpoint
ALTER TABLE "purchase_products" ADD CONSTRAINT "purchase_products_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_oem_product_id_oem_products_id_fk" FOREIGN KEY ("oem_product_id") REFERENCES "public"."oem_products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_identity_v2" ON "purchase_products" USING btree (coalesce("account_id"::text, 'global'),"market","shop_number","product_number",md5(coalesce("product_url", '')));--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_variant_v2" ON "purchase_product_variants" USING btree ("product_id","color","size","option_key");