# Architecture

StyleUp is a modular monolith **per app**: two independent Next.js applications
in one git repository, `frontend/` (port 3010) and `backend/` (port 3001), and one
PostgreSQL database that only the backend touches. No Turborepo, Nx or workspace
tooling: each app has its own `package.json`, lockfile and `node_modules`.

Inside the backend there are no internal network calls, no dependency injection
framework and no separate services.

## MVP scope

Six Beauty Worlds exist: Hair, Nails, Makeup, Skin, Eyes, Body. Only **Hair** is
bookable at launch. The other five accept sign-ups to a two-sided waitlist
(clients and professionals). Which worlds are bookable is data
(`beauty_worlds.booking_enabled`), not code.

## Layout

```
backend/src/
  app/
    api/health/        Liveness check
    api/auth/[...all]/ Better Auth handler (not wrapped by createRouteHandler)
    api/v1/            Versioned REST API: users, glow-id, clients, professionals
  modules/             One folder per feature; each has a README
    auth users glow-id clients professionals worlds services media looks
    feed discovery availability bookings waitlist admin audit
  server/http/         Route wrapper, responses, pagination, request parsing, CSRF, rate limit
  infrastructure/
    db/                Drizzle client, schema/ (all 23 tables), seeds/, error classifier
    storage/           Cloudflare R2
    logging/           Pino logger and error serializer
  config/              Environment schemas and security headers
  shared/              errors/ · validation/ · types/   (importable anywhere)
backend/drizzle/       SQL migrations (generated + custom)
backend/scripts/       db-seed.ts, generate-erd.ts
backend/tests/         unit/ · integration/ · db/ · e2e/
```

Implemented so far: `auth`, `users`, `glow-id`, `clients`, `professionals`,
`audit`, `worlds`, `waitlist`, `services`, `availability`, `media` and `looks`. The Professional
module handles onboarding, World memberships and locations. Availability manages
weekly rules and dated exceptions. Phase 05 computes slots on demand and stores
appointments, status history and references.
Tables are centralised in `infrastructure/db/schema/` (one import point,
one migration history, cross-module foreign keys) while each module will own
the queries against them.

The frontend server proxy authenticates the hop to the backend. Handlers still
authorize users and resources at the API.

## Browser, frontend and backend

```
Browser ──▶ frontend :3010 ──(rewrite, server-side)──▶ backend :3001 ──▶ PostgreSQL
              /api/auth/*  ─────────────────────────────▶ /api/auth/*
              /api/v1/*    ─────────────────────────────▶ /api/v1/*
```

The browser only ever talks to the frontend origin. `frontend/src/proxy.ts`
rewrites `/api/auth/*` and `/api/v1/*` to `BACKEND_INTERNAL_URL` (default
`http://localhost:3001`; mandatory on Vercel). Consequences:

- **Cookies** are set for the frontend origin by the backend's response and
  forwarded by the proxy. They are first-party, `HttpOnly`, `SameSite=Lax`,
  `Secure` in production, prefixed `styleup.` (`__Secure-styleup.` in
  production). The frontend JavaScript cannot read them.
- **CORS is not used.** The backend emits no `Access-Control-*` headers, so a
  page on another origin cannot read its responses, and there is no credentialed
  wildcard anywhere. Calling `:3001` directly from a browser app is unsupported.
  If a separate public API origin is ever needed, add an explicit allow-list of
  exact origins; never `*` with credentials.
- **Trusted origin** is `BETTER_AUTH_URL`, which on the backend is the
  **frontend's public origin** (`http://localhost:3010` locally), not the
  backend port. Better Auth's `trustedOrigins` and our CSRF check both use it.
- **CSRF** has three layers: `SameSite=Lax` cookies; `assertSameOrigin` in
  `createRouteHandler` for every non-safe method (Origin must equal the public
  origin, or `Sec-Fetch-Site: same-origin` when Origin is absent); and Better
  Auth's own checks for `/api/auth/*`. The proxy forwards the browser's `Origin`
  unchanged, which is why the origin seen by the backend is the public one.
- **Better Auth caveats.** Its Origin validation only runs when the request
  carries cookies (a cookie-less sign-up is not a CSRF vector) and it skips the
  check by default when `NODE_ENV=test`. We pin `disableOriginCheck: false` and
  `disableCSRFCheck: false`, and a test proves a cookie plus a foreign Origin is
  rejected with 403. The auth handler is mounted directly and is **not** wrapped
  by `createRouteHandler`. Its own wrapper adds a request ID and preserves
  Better Auth's error format for requests it handles.
- **Client IP.** The frontend forwards a short-lived signed assertion. Both
  rate limiters use the verified client identity or the shared fallback. Vercel
  IP trust stays off until operators verify the edge boundary.
- **Secrets.** The frontend server shares only the dedicated proxy key with the
  backend. Database, Better Auth, email and R2 credentials stay in the backend.
  The frontend's lint rule confines the proxy secret lookup to its server entrypoint.

## Layers and dependency direction

```
app (route handlers)  ->  modules (services)  ->  infrastructure
        |                        |
        v                        v
   server/http                 shared, config
```

| Concern          | Lives in                             | Rule                                         |
| ---------------- | ------------------------------------ | -------------------------------------------- |
| HTTP handling    | `app/api/**/route.ts`, `server/http` | Parse, call one service, shape the response. |
| Business logic   | `modules/<m>/<m>.service.ts`         | No `Request` / `Response` objects.           |
| Database access  | `modules/<m>/<m>.repository.ts`      | Only place a module queries Drizzle.         |
| Validation       | `modules/<m>/<m>.schemas.ts`         | `z.strictObject` for request bodies.         |
| Authorization    | Services, using `modules/auth`       | Checked next to the data.                    |
| External systems | `infrastructure/`                    | No business rules.                           |

Create `service`, `repository` and `schemas` files when a module has real content
for them, not before. A module uses another module through its service, never by
reaching into its repository.

`server-only` is imported by every module that must not reach the browser, so an
import from a Client Component fails the build. ESLint also stops `app/` from
importing `infrastructure/` and keeps `process.env` inside `config/`.

## Request flow

For an authenticated write:

1. `next.config.ts` attaches security headers.
2. `createRouteHandler` assigns a request ID, applies the rate limiter if one is
   set, and rejects cross-origin writes.
3. The handler calls `requireUser` / `requireRole`, then `readJsonBody` with a
   Zod schema.
4. The service checks ownership and business rules, then calls its repository.
5. The handler returns `ok(dto)`. Return explicit DTOs, never raw rows.
6. Any thrown error becomes the standard error envelope. Details go to the log
   under the same request ID.

An illustrative handler (not yet in the codebase):

```ts
export const POST = createRouteHandler(async ({ request }) => {
  const user = await requireRole(request.headers, "PROFESSIONAL");
  const input = await readJsonBody(request, createServiceSchema);
  return created(await createService(user, input));
});
```

## API conventions

Envelopes, status codes, pagination and sorting are in
[api-conventions.md](api-conventions.md).

## Database connections

`getDb()` creates one `pg` pool per function instance on first use. The pool is
small, closes idle clients quickly and is registered with Vercel's
`attachDatabasePool`. Use the provider's transaction pooler for `DATABASE_URL`,
and a direct URL for migrations.

## Authentication status (Phase 02)

`modules/auth` configures Better Auth (email/password; Google when configured),
mounted at `/api/auth/*` through `server/http/auth-handler.ts`, which adds the
request id, `Retry-After`, `no-store`, path-only logging and strips session tokens
from sign-in/sign-up responses. Registration chooses `CLIENT` or `PROFESSIONAL`;
`users`, `glow-id`, `clients` and `professionals` provision and serve the identity.
Everything is described in [authentication.md](authentication.md); the frontend
contract is [frontend-integration.md](frontend-integration.md) and
[openapi.yaml](openapi.yaml).

Auth reaches the rest of the application only through the `AuthServices` interface
(`auth-services.ts`: is-active check, email, identity provisioning, audit, log), so
the configuration runs against fakes in tests and real services in production.

## Roles

`CLIENT`, `PROFESSIONAL`, `ADMIN`. A user may only choose the first two. The
`role` field rejects client input, and Better Auth's database hooks refuse to
write `ADMIN`.

Email registration requires `accountType` (`CLIENT` or `PROFESSIONAL`), validated with
`publicRoleSchema` and written by a server-side hook. Social sign-ins start as
`CLIENT` with no identity and must choose once via `POST /users/me/onboarding`.

The admin module uses `admin.users.read` and `admin.users.disable` permissions
with verified sessions and user-scoped rate limits. It delegates the disable
transaction to the account lifecycle service. The first administrator is
provisioned out of band by the database owner.

## Concurrency and consistency

Rules that must hold under concurrent requests live in the database, not in
application code: double-booking (`bookings_no_overlap`), unique GlowIDs,
idempotent booking creation, and one primary location. Services translate the
resulting SQLSTATE through `classifyDbError` into a `409` or `422`; they must not
pre-check and then insert as a substitute. See [database.md](database.md).

Phase 03 services belong to the professional and World. They apply at any
eligible location. A service keeps its World for the life of the row so
booking and Look references remain valid. Public catalog and profile reads
use the same published-profile and booking-capability checks.

Schedule writes use the professional profile lock shared with location
mutations and profile edits. A weekly replacement deletes and inserts all
intervals and records one audit event in a transaction. PostgreSQL rejects
overlap within each scope. The service also rejects overlap between global
hours and hours at a location. Exceptions use the same owner lock to reject
same-scope contradictions even under concurrent requests. The availability
module generates location-aware slots with the Phase 03D override precedence.

## Planned additions

- Redis (or the platform firewall) for rate limiting if the Postgres limiter becomes a
  bottleneck; today both limiters use the `rate_limits` table.
- OpenAPI: `docs/openapi.yaml` is hand-written; generate it from the Zod
  schemas with `z.toJSONSchema()` once more routes exist.

## Phase 05 scheduling and booking

Weekly wall-clock rules use the professional’s IANA timezone. The engine maps
rules across timezone offset transitions so skipped times produce no slots and
repeated times produce distinct UTC instants. Professional-wide weekly rules
apply at eligible locations. Available exceptions add time. Unavailable
exceptions subtract time and take precedence. Existing appointments block the
professional across locations. The end of a slot is exclusive.

Availability reads use bounded time windows and read-only snapshots. Preview
reads batch schedule, exception and appointment queries. Preview work is capped
at 40 services across 12 professionals per batch. Profiles summarize their
listed services. Use a specific service availability endpoint for a booking
decision. A null preview can also mean that an offer was outside the preview cap.

Booking creation serializes requests for the same client idempotency key and
locks the professional profile alongside catalog, Looks and scheduling writes.
It rechecks eligibility and the complete slot under that lock. PostgreSQL's
exclusion constraint is the final guard across backend instances.
Public booking entries use stable service IDs and Look public IDs. The expiry
worker cancels bounded batches and records every transition.

## Phase 06 discovery and administration

Discovery ranks published professionals over public profile names, eligible
services and permitted locations. It uses keyset pagination on the chosen
sort key and GlowID. PostgreSQL does candidate matching, filtering and sorting.
The response enriches only the current page with batched locations, memberships,
up to three services and the latest eligible portfolio Look. Booking previews
reuse the existing service and professional caps. Bookable status reflects a
verified professional, a matching active offer and applicable hours at a matching
active location.

Administrator reads use a dedicated user DTO. Account disabling locks the target,
changes its status, revokes all sessions and writes the audit event in one
transaction. Published discovery, public profile and feed queries filter out
disabled accounts. Booking creation checks the same account state under its
transaction locks.
