CREATE TYPE "public"."perk_redemption_status" AS ENUM('ISSUED', 'REDEEMED');--> statement-breakpoint
CREATE TABLE "perk_redemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"perk_id" uuid NOT NULL,
	"property_id" uuid,
	"point_cost" integer NOT NULL,
	"status" "perk_redemption_status" DEFAULT 'ISSUED' NOT NULL,
	"token_expires_at" timestamp with time zone NOT NULL,
	"redeemed_at" timestamp with time zone,
	"redeemed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "perk_redemption_cost_positive" CHECK ("perk_redemptions"."point_cost" > 0)
);
--> statement-breakpoint
ALTER TABLE "perk_redemptions" ADD CONSTRAINT "perk_redemptions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perk_redemptions" ADD CONSTRAINT "perk_redemptions_perk_id_perks_id_fk" FOREIGN KEY ("perk_id") REFERENCES "public"."perks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perk_redemptions" ADD CONSTRAINT "perk_redemptions_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perk_redemptions" ADD CONSTRAINT "perk_redemptions_redeemed_by_accounts_id_fk" FOREIGN KEY ("redeemed_by") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "perk_redemptions_account_perk_uq" ON "perk_redemptions" USING btree ("account_id","perk_id");--> statement-breakpoint
CREATE INDEX "perk_redemptions_account_idx" ON "perk_redemptions" USING btree ("account_id","created_at");