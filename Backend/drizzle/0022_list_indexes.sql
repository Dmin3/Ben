DROP INDEX "activities_date_idx";--> statement-breakpoint
CREATE INDEX "deposit_alert_account_time_idx" ON "deposit_alerts" USING btree ("account_id","created_at","id");--> statement-breakpoint
CREATE INDEX "deposit_created_idx" ON "deposit_transactions" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "deposit_occurred_idx" ON "deposit_transactions" USING btree ("occurred_on");--> statement-breakpoint
CREATE INDEX "oem_photo_product_idx" ON "oem_photos" USING btree ("product_id","created_at");--> statement-breakpoint
CREATE INDEX "order_file_order_idx" ON "order_files" USING btree ("order_id","created_at");--> statement-breakpoint
CREATE INDEX "work_status_created_idx" ON "work_orders" USING btree ("status","created_at","id");--> statement-breakpoint
CREATE INDEX "work_oem_created_idx" ON "work_orders" USING btree ("oem_product_id","created_at");--> statement-breakpoint
CREATE INDEX "work_factory_created_idx" ON "work_orders" USING btree ("factory_id","created_at","id");--> statement-breakpoint
CREATE INDEX "activities_time_id_idx" ON "activities" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "activities_area_time_idx" ON "activities" USING btree ("area","created_at","id");--> statement-breakpoint
CREATE INDEX "activities_actor_time_idx" ON "activities" USING btree ("actor_user_id","created_at","id");