CREATE TABLE "loyalty_tiers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"name" text NOT NULL,
	"min_tier_credits" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "loyalty_tiers_min_credits_non_negative" CHECK ("loyalty_tiers"."min_tier_credits" >= 0)
);
--> statement-breakpoint
CREATE TABLE "wallet_cash_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"entry_type" "entry_type" NOT NULL,
	"amount_cents" integer NOT NULL,
	"reason" text NOT NULL,
	"ref_type" text,
	"ref_id" text,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallet_cash_entries_amount_positive" CHECK ("wallet_cash_entries"."amount_cents" > 0)
);
--> statement-breakpoint
ALTER TABLE "loyalty_wallets" ALTER COLUMN "tier" SET DATA TYPE text USING "tier"::text;--> statement-breakpoint
ALTER TABLE "loyalty_wallets" ALTER COLUMN "tier" SET DEFAULT 'SILVER';--> statement-breakpoint
ALTER TABLE "properties" ALTER COLUMN "currency" SET DEFAULT 'INR';--> statement-breakpoint
ALTER TABLE "loyalty_tiers" ADD CONSTRAINT "loyalty_tiers_group_id_resort_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."resort_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_cash_entries" ADD CONSTRAINT "wallet_cash_entries_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "loyalty_tiers_group_name_uq" ON "loyalty_tiers" USING btree ("group_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "loyalty_tiers_group_threshold_uq" ON "loyalty_tiers" USING btree ("group_id","min_tier_credits");--> statement-breakpoint
CREATE UNIQUE INDEX "wallet_cash_entries_idempotency_uq" ON "wallet_cash_entries" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "wallet_cash_entries_account_idx" ON "wallet_cash_entries" USING btree ("account_id","created_at");--> statement-breakpoint
DROP TYPE "public"."tier";--> statement-breakpoint
INSERT INTO "loyalty_tiers" ("group_id", "name", "min_tier_credits")
SELECT g."id", ladder."name", ladder."min_tier_credits"
FROM "resort_groups" g
CROSS JOIN (
	VALUES
		('SILVER', 0),
		('GOLD', 25000),
		('PLATINUM', 75000),
		('CHAIRMAN', 200000)
) AS ladder("name", "min_tier_credits")
ON CONFLICT ("group_id", "name") DO NOTHING;