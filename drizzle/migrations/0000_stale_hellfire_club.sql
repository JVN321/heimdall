CREATE TYPE "public"."account_role" AS ENUM('GUEST', 'STAFF', 'PROPERTY_ADMIN', 'GROUP_ADMIN');--> statement-breakpoint
CREATE TYPE "public"."account_status" AS ENUM('ACTIVE', 'SUSPENDED', 'DELETED');--> statement-breakpoint
CREATE TYPE "public"."earn_category" AS ENUM('ROOM', 'DINING', 'SHOW', 'TABLE', 'SPA', 'GAMING', 'PROMO', 'COMP');--> statement-breakpoint
CREATE TYPE "public"."entry_type" AS ENUM('CREDIT', 'DEBIT');--> statement-breakpoint
CREATE TYPE "public"."ledger_source" AS ENUM('GAMING', 'ROOM', 'DINING', 'SHOW', 'TABLE', 'SPA', 'PROMO', 'COMP', 'REFUND');--> statement-breakpoint
CREATE TYPE "public"."property_status" AS ENUM('ACTIVE', 'PAUSED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."reservation_status" AS ENUM('HELD', 'CONFIRMED', 'CHECKED_IN', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."tier" AS ENUM('SILVER', 'GOLD', 'PLATINUM', 'CHAIRMAN');--> statement-breakpoint
CREATE TYPE "public"."venue_kind" AS ENUM('SHOW', 'DINING', 'CABANA', 'TABLE');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"property_id" uuid,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" "account_role" DEFAULT 'GUEST' NOT NULL,
	"status" "account_status" DEFAULT 'ACTIVE' NOT NULL,
	"cage_member_id" text,
	"locale" text DEFAULT 'en-US' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "boost_bands" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL,
	"occupancy_below_pct" double precision NOT NULL,
	"multiplier_bps" integer NOT NULL,
	"daily_cap_points" integer,
	"valid_from" timestamp with time zone DEFAULT now() NOT NULL,
	"valid_to" timestamp with time zone,
	CONSTRAINT "boost_multiplier_range" CHECK ("boost_bands"."multiplier_bps" BETWEEN 10000 AND 30000)
);
--> statement-breakpoint
CREATE TABLE "earn_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL,
	"category" "earn_category" NOT NULL,
	"base_rate_bps" integer NOT NULL,
	"tier_bonus" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"valid_from" timestamp with time zone DEFAULT now() NOT NULL,
	"valid_to" timestamp with time zone,
	CONSTRAINT "earn_rate_non_negative" CHECK ("earn_rules"."base_rate_bps" >= 0)
);
--> statement-breakpoint
CREATE TABLE "earn_thresholds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL,
	"category" "earn_category" NOT NULL,
	"min_amount_cents" integer NOT NULL,
	"bonus_points" integer NOT NULL,
	"valid_from" timestamp with time zone DEFAULT now() NOT NULL,
	"valid_to" timestamp with time zone,
	CONSTRAINT "threshold_amount_non_negative" CHECK ("earn_thresholds"."min_amount_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"key" text PRIMARY KEY NOT NULL,
	"account_id" uuid,
	"endpoint" text NOT NULL,
	"request_hash" text NOT NULL,
	"response" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "loyalty_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"entry_type" "entry_type" NOT NULL,
	"source" "ledger_source" NOT NULL,
	"points" integer NOT NULL,
	"tier_credits" integer DEFAULT 0 NOT NULL,
	"multiplier_bps" integer DEFAULT 10000 NOT NULL,
	"money_cents" integer,
	"ref_type" text,
	"ref_id" text,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_points_positive" CHECK ("loyalty_ledger"."points" > 0)
);
--> statement-breakpoint
CREATE TABLE "loyalty_wallets" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"points" integer DEFAULT 0 NOT NULL,
	"tier_credits" integer DEFAULT 0 NOT NULL,
	"tier" "tier" DEFAULT 'SILVER' NOT NULL,
	"version" bigint DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallet_points_non_negative" CHECK ("loyalty_wallets"."points" >= 0),
	CONSTRAINT "wallet_credits_non_negative" CHECK ("loyalty_wallets"."tier_credits" >= 0)
);
--> statement-breakpoint
CREATE TABLE "outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aggregate_type" text NOT NULL,
	"aggregate_id" text NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "passkeys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"credential_id" text NOT NULL,
	"public_key" text NOT NULL,
	"counter" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "perks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"category" "earn_category" NOT NULL,
	"point_cost" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "perk_cost_positive" CHECK ("perks"."point_cost" > 0)
);
--> statement-breakpoint
CREATE TABLE "play_limits" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"daily_cap_cents" integer,
	"spent_today_cents" integer DEFAULT 0 NOT NULL,
	"session_limit_minutes" integer,
	"locked" boolean DEFAULT false NOT NULL,
	"locked_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "limits_cap_non_negative" CHECK ("play_limits"."daily_cap_cents" IS NULL OR "play_limits"."daily_cap_cents" >= 0),
	CONSTRAINT "limits_spent_non_negative" CHECK ("play_limits"."spent_today_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "processed_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"consumer" text NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "properties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"status" "property_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "property_metrics" (
	"property_id" uuid PRIMARY KEY NOT NULL,
	"occupancy_pct" double precision NOT NULL,
	"source" text DEFAULT 'ADMIN' NOT NULL,
	"measured_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" bigint DEFAULT 1 NOT NULL,
	CONSTRAINT "occupancy_range" CHECK ("property_metrics"."occupancy_pct" >= 0 AND "property_metrics"."occupancy_pct" <= 100)
);
--> statement-breakpoint
CREATE TABLE "reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"show_id" uuid NOT NULL,
	"status" "reservation_status" DEFAULT 'CONFIRMED' NOT NULL,
	"seats" integer DEFAULT 1 NOT NULL,
	"amount_cents" integer NOT NULL,
	"earn_rule_id" uuid,
	"boost_band_id" uuid,
	"earn_multiplier_bps" integer DEFAULT 10000 NOT NULL,
	"points_quoted" integer,
	"points_earned" integer,
	"qr_token_hash" text,
	"checked_in_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reservation_amount_non_negative" CHECK ("reservations"."amount_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "resort_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"kind" "venue_kind" NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"capacity" integer NOT NULL,
	"remaining" integer NOT NULL,
	"price_cents" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shows_remaining_range" CHECK ("shows"."remaining" >= 0 AND "shows"."remaining" <= "shows"."capacity")
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_group_id_resort_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."resort_groups"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boost_bands" ADD CONSTRAINT "boost_bands_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "earn_rules" ADD CONSTRAINT "earn_rules_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "earn_thresholds" ADD CONSTRAINT "earn_thresholds_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_ledger" ADD CONSTRAINT "loyalty_ledger_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_ledger" ADD CONSTRAINT "loyalty_ledger_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_wallets" ADD CONSTRAINT "loyalty_wallets_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passkeys" ADD CONSTRAINT "passkeys_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perks" ADD CONSTRAINT "perks_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "play_limits" ADD CONSTRAINT "play_limits_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "properties" ADD CONSTRAINT "properties_group_id_resort_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."resort_groups"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_metrics" ADD CONSTRAINT "property_metrics_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_show_id_shows_id_fk" FOREIGN KEY ("show_id") REFERENCES "public"."shows"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_earn_rule_id_earn_rules_id_fk" FOREIGN KEY ("earn_rule_id") REFERENCES "public"."earn_rules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_boost_band_id_boost_bands_id_fk" FOREIGN KEY ("boost_band_id") REFERENCES "public"."boost_bands"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shows" ADD CONSTRAINT "shows_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_email_uq" ON "accounts" USING btree ("email");--> statement-breakpoint
CREATE INDEX "accounts_property_idx" ON "accounts" USING btree ("property_id");--> statement-breakpoint
CREATE UNIQUE INDEX "boost_bands_uq" ON "boost_bands" USING btree ("property_id","occupancy_below_pct");--> statement-breakpoint
CREATE UNIQUE INDEX "earn_rules_uq" ON "earn_rules" USING btree ("property_id","category","valid_from");--> statement-breakpoint
CREATE UNIQUE INDEX "earn_thresholds_uq" ON "earn_thresholds" USING btree ("property_id","category","min_amount_cents");--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_idempotency_uq" ON "loyalty_ledger" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "ledger_account_idx" ON "loyalty_ledger" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "ledger_property_idx" ON "loyalty_ledger" USING btree ("property_id","created_at");--> statement-breakpoint
CREATE INDEX "outbox_pending_idx" ON "outbox" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "passkeys_credential_uq" ON "passkeys" USING btree ("credential_id");--> statement-breakpoint
CREATE UNIQUE INDEX "properties_slug_uq" ON "properties" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "reservations_account_idx" ON "reservations" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "reservations_show_idx" ON "reservations" USING btree ("show_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shows_property_slug_uq" ON "shows" USING btree ("property_id","slug");