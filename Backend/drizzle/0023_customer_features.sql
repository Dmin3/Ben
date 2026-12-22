CREATE TABLE "account_certificates" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"object_key" text NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "account_certificates_object_key_unique" UNIQUE("object_key")
);
--> statement-breakpoint
CREATE TABLE "purchase_product_accounts" (
	"product_id" uuid NOT NULL,
	"account_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "remittance_accounts" ADD COLUMN "holder_address" text;--> statement-breakpoint
ALTER TABLE "account_certificates" ADD CONSTRAINT "account_certificates_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_product_accounts" ADD CONSTRAINT "purchase_product_accounts_product_id_purchase_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."purchase_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_product_accounts" ADD CONSTRAINT "purchase_product_accounts_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_recipient_idx" ON "purchase_product_accounts" USING btree ("product_id","account_id");--> statement-breakpoint
CREATE INDEX "purchase_recipient_account_idx" ON "purchase_product_accounts" USING btree ("account_id");