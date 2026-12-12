import { createHash } from "node:crypto";

import { GraphQLError } from "graphql";
import type { Plugin } from "graphql-yoga";

/**
 * The four operations the web shell is allowed to run in production. The hash
 * is SHA-256 over the exact document string below; clients must ship the same
 * bytes (Apollo's automatic persisted queries do this).
 *
 * In dev (`PERSISTED_QUERIES` unset) raw documents are allowed so GraphiQL and
 * ad-hoc agents keep working. Set `PERSISTED_QUERIES=strict` to lock the BFF to
 * this registry — unknown hashes never reach the parser.
 */
export type PersistedQuery = {
  name: string;
  document: string;
  hash: string;
};

export type PersistedQueryMode = "strict" | "off";

function define(name: string, document: string): PersistedQuery {
  return { name, document, hash: createHash("sha256").update(document).digest("hex") };
}

export const PERSISTED_QUERIES: readonly PersistedQuery[] = [
  define("Wallet", "query Wallet { wallet { points tier tierCredits version } }"),
  define(
    "ShowsWithEarnPreview",
    "query ShowsWithEarnPreview($propertyId: ID!, $category: EarnCategory!, $amountCents: Int!) { shows(propertyId: $propertyId) { id title kind startsAt remaining priceCents } earnPreview(propertyId: $propertyId, category: $category, amountCents: $amountCents) { basePoints tierBonusPoints boostPoints thresholdBonus totalPoints multiplierBps boostLabel boostExhausted } }",
  ),
  define(
    "BookShow",
    "mutation BookShow($showId: ID!, $seats: Int!) { bookShow(showId: $showId, seats: $seats) { reservation { id propertyId showId status seats amountCents pointsQuoted pointsEarned earnMultiplierBps createdAt checkedInAt } earn { basePoints tierBonusPoints boostPoints thresholdBonus totalPoints multiplierBps boostLabel boostExhausted } } }",
  ),
  define(
    "Limits",
    "query Limits { limits { dailyCapCents spentTodayCents sessionLimitMinutes locked } }",
  ),
];

export const PERSISTED_QUERY_BY_HASH: ReadonlyMap<string, PersistedQuery> = new Map(
  PERSISTED_QUERIES.map((query) => [query.hash, query]),
);

/** Extracts `extensions.persistedQuery.sha256Hash` without trusting its shape. */
export function extractPersistedQueryHash(extensions: unknown): string | null {
  if (typeof extensions !== "object" || extensions === null) return null;
  const persistedQuery = (extensions as Record<string, unknown>).persistedQuery;
  if (typeof persistedQuery !== "object" || persistedQuery === null) return null;
  const hash = (persistedQuery as Record<string, unknown>).sha256Hash;
  return typeof hash === "string" ? hash.toLowerCase() : null;
}

function persistedQueryError(code: string, message: string): GraphQLError {
  return new GraphQLError(message, { extensions: { code } });
}

export function persistedQueriesPlugin(mode: PersistedQueryMode): Plugin {
  return {
    onParams({ params, setParams, setResult }) {
      // Yoga's built-in "must provide query string" check runs after user
      // onParams hooks; give it a harmless query so our structured error wins.
      const reject = (code: string, message: string) => {
        setParams({ ...params, query: "query PersistedQueryRejected { __typename }" });
        setResult({ errors: [persistedQueryError(code, message)] });
      };

      const hash = extractPersistedQueryHash(params.extensions);
      const registered = hash ? PERSISTED_QUERY_BY_HASH.get(hash) : undefined;

      if (mode === "strict") {
        if (!hash) {
          reject(
            "persisted_query_required",
            "PERSISTED_QUERIES=strict requires extensions.persistedQuery.sha256Hash",
          );
          return;
        }
        if (!registered) {
          reject(
            "PERSISTED_QUERY_NOT_FOUND",
            `No registered operation for persisted query hash ${hash}`,
          );
          return;
        }
        // The registry document wins even if the client also sent a raw query.
        setParams({ ...params, query: registered.document });
        return;
      }

      // Dev convenience: allow hash-only requests for known operations.
      if (!params.query) {
        if (!registered) {
          reject(
            "PERSISTED_QUERY_NOT_FOUND",
            `No registered operation for persisted query hash ${hash ?? "(missing)"}`,
          );
          return;
        }
        setParams({ ...params, query: registered.document });
      }
    },
  };
}
