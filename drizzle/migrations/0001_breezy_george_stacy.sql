CREATE TABLE "wallet_topups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"amount_cents" integer NOT NULL,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallet_topups_amount_positive" CHECK ("wallet_topups"."amount_cents" > 0)
);
--> statement-breakpoint
ALTER TABLE "loyalty_wallets" ADD COLUMN "cash_balance_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "wallet_topups" ADD CONSTRAINT "wallet_topups_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wallet_topups_idempotency_uq" ON "wallet_topups" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "wallet_topups_account_idx" ON "wallet_topups" USING btree ("account_id","created_at");--> statement-breakpoint
ALTER TABLE "loyalty_wallets" ADD CONSTRAINT "wallet_cash_balance_non_negative" CHECK ("loyalty_wallets"."cash_balance_cents" >= 0);