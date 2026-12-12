import { createRoute } from "@hono/zod-openapi";
import { getWallet, listLedger } from "@resort/core";

import { toLedgerEntryDto, toWalletDto } from "../dto.js";
import { errorBody } from "../errors.js";
import {
  errorSchema,
  jsonContent,
  ledgerQuerySchema,
  ledgerResponseSchema,
  walletSchema,
} from "../schemas.js";
import type { AppDeps, AppType } from "../types.js";

const walletRoute = createRoute({
  method: "get",
  path: "/api/v1/wallet",
  tags: ["Loyalty"],
  summary: "Wallet balance, tier and progress to the next tier",
  security: [{ bearerAuth: [] }],
  responses: {
    200: jsonContent(walletSchema, "The member's single group-wide wallet"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
    404: jsonContent(errorSchema, "Wallet not provisioned"),
  },
});

const ledgerRoute = createRoute({
  method: "get",
  path: "/api/v1/ledger",
  tags: ["Loyalty"],
  summary: "Newest-first points ledger for the authenticated member",
  security: [{ bearerAuth: [] }],
  request: { query: ledgerQuerySchema },
  responses: {
    200: jsonContent(ledgerResponseSchema, "Ledger entries, newest first"),
    400: jsonContent(errorSchema, "Invalid query parameters"),
    401: jsonContent(errorSchema, "Missing or invalid bearer token"),
  },
});

export function registerLoyaltyRoutes(app: AppType, deps: AppDeps): void {
  app.openapi(walletRoute, async (c) => {
    const account = c.get("account");
    const wallet = await getWallet(deps.db, account.id);
    if (!wallet) {
      return c.json(errorBody("not_found", "Wallet not provisioned for this account"), 404);
    }
    return c.json(toWalletDto(wallet), 200);
  });

  app.openapi(ledgerRoute, async (c) => {
    const account = c.get("account");
    const { limit } = c.req.valid("query");
    const entries = await listLedger(deps.db, account.id, limit);
    return c.json({ entries: entries.map(toLedgerEntryDto) }, 200);
  });
}
