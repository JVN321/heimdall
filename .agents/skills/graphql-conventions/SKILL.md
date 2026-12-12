---
name: graphql-conventions
description: Pins the GraphQL Yoga and Pothos conventions for this repo. Use when adding or changing a resolver, Pothos type, persisted operation, DataLoader, or mutation in apps/bff-web, when wiring the /graphql route in Hono, or when deciding whether a new endpoint belongs on the GraphQL BFF or the REST/OpenAPI BFF.
---

# GraphQL Conventions — bff-web

## 1. Scope: one protocol per BFF

GraphQL exists **only** in `apps/bff-web`. `apps/bff-mobile` stays REST/OpenAPI 3.1.

Why: the native client needs bearer auth, delta sync and push over a generated
typed client, where a persisted-query CDN cache buys nothing (ADR-004).

A GraphQL endpoint in `bff-mobile` is a review rejection, not a design trade-off.
New mobile capability → new OpenAPI operation in `packages/contracts`.

## 2. Schema: Pothos code-first, source of truth in `packages/contracts`

- The schema is built with **Pothos** in `packages/contracts/src/graphql/`;
  `bff-web` imports the built schema and declares no types of its own.
- One module per aggregate (`order.ts`, `customer.ts`), composed in `schema.ts`.
- Field types derive from `packages/domain` Zod schemas, so runtime validation
  and TypeScript types cannot drift. No hand-written SDL, no codegen round-trip.
- Resolver order: auth check → input validation → call `core-api` or a read
  model → return. Resolvers never touch SQL, Mongo or Kafka directly.
- Naming: types `PascalCase`, fields `camelCase`, enums `UPPER_SNAKE`, mutations
  verb-first (`shipOrder`). Additive changes only — never rename or retype a field.

## 3. Mount: Yoga inside Hono on GET and POST

```ts
// apps/bff-web/src/index.ts
const app = new Hono();
app.on(['GET', 'POST'], '/graphql', (c) => yoga.fetch(c.req.raw));
```

`yoga.fetch` takes the raw `Request`, so one handler serves GET (persisted query
in the URL, CDN-cacheable) and POST (mutations).

## 4. Persisted operations: hash over GET, locked down in production

The client sends `?extensions={"persistedQuery":{"sha256Hash":"…"}}`; the **hash
is the cache key**, so Cloudflare can serve it and Valkey can hold it under
`gql:<hash>:<tenant>` with `s-maxage=30, stale-while-revalidate=120`.

```ts
// apps/bff-web/src/graphql.ts
import { createYoga } from 'graphql-yoga';
import { usePersistedOperations } from '@graphql-yoga/plugin-persisted-operations';

const isProd = process.env.NODE_ENV === 'production';

export const yoga = createYoga({
  schema,
  plugins: [
    usePersistedOperations({
      getPersistedOperation: (hash) => persistedStore.get(hash), // build artifact or Valkey
      allowArbitraryOperations: !isProd, // prod: hashes only
    }),
  ],
  graphiql: !isProd, // never exposed in production
  maskedErrors: isProd, // no stack traces or internals to clients
});
```

## 5. DataLoader: per request, beside the context

Loaders are created **inside** `createContext`, never at module scope. A
module-global loader caches rows across requests and leaks one tenant's data to
the next — the classic review finding. Batch keys must also be tenant-scoped.

```ts
// apps/bff-web/src/context.ts
export const createContext = (c: Context) => {
  const tenantId = c.get('tenantId');
  return {
    tenantId,
    session: c.get('session'),
    loaders: {
      order: new DataLoader((ids: readonly string[]) => orderRepo.findByIds(ids, tenantId)),
      customer: new DataLoader((ids: readonly string[]) => customerRepo.findByIds(ids, tenantId)),
    },
  };
};
```

## 6. Mutations and session

- Every mutation requires an `Idempotency-Key` (in `extensions` or the
  `idempotency-key` header). Missing key → `BAD_USER_INPUT`; same key with a
  different payload → `IDEMPOTENCY_KEY_REUSED`. See `api-and-interface-design`
  for the atomic claim.
- `bff-web` session cookie: `SameSite=Lax; HttpOnly; Secure`, 15-minute sliding
  expiry, plus a double-submit **CSRF token** validated on every POST mutation.
  Bearer tokens are `bff-mobile`'s transport and never reach `bff-web`.

## 7. Review checklist

- [ ] No GraphQL outside `apps/bff-web`; no SDL hand-written inside the app.
- [ ] New schema field is additive and optional.
- [ ] Loader created in `createContext`, batched query is tenant-scoped.
- [ ] Mutation reads and honours `Idempotency-Key`.
- [ ] Production: `allowArbitraryOperations: false`, `graphiql: false`, `maskedErrors: true`.
