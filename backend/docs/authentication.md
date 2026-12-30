# Authentication, authorization and identity (Phase 02)

How accounts, sessions, roles, GlowIDs and profiles work, what was verified, and
what is **not** verified yet. Read [security.md](security.md) for the control
status tables and [frontend-integration.md](frontend-integration.md) for how the
frontend uses it.

Status words used here:

- **Verified**: covered by a test that ran (see "Verification" at the end).
- **Externally unverified**: implemented and tested against a simulation, but
  never run against the real third-party service.
- **Pending configuration**: code exists, needs credentials or infrastructure.
- **Future phase** / **Known limitation**: as stated.

## Configurable email verification

`EMAIL_VERIFICATION_REQUIRED` accepts `true` or `false` and defaults to `true`
when absent. In required mode, email/password sign-up and sign-in keep the
existing provisional session so users can verify their address. The application
still requires verification for protected actions. In optional mode, Clients and
Professionals can finish onboarding and use their role's features, and signup
skips the automatic email. The stored verification status changes only after
valid verification. Existing unverified accounts are subject to verification
checks again when required mode is restored. Administrator permissions and
social account linking still require a verified email.

`GET /api/v1/auth-policy` reports the deployment policy and whether password
recovery mail is available. `GET /api/v1/users/me` returns both the stored
`emailVerified` and the role-specific `emailVerificationRequired`.
With email delivery unavailable, reset requests return
`503 PASSWORD_RECOVERY_UNAVAILABLE` regardless of account existence. With
email available, the reset response remains uniform for known and unknown
addresses. Registration trims email, accepts conventional syntax up to 254
characters, and keeps the existing lowercase uniqueness check.

## Overview

| Concern         | Mechanism                                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------- |
| Auth engine     | Better Auth 1.7.30, mounted at `/api/auth/*`, Drizzle adapter, PostgreSQL                                            |
| Sign-in methods | Email + password (always); Google (only when both credentials are configured)                                        |
| Roles           | `CLIENT`, `PROFESSIONAL`, `ADMIN`. `ADMIN` is never self-assigned                                                    |
| Session         | Server-side session row; opaque signed cookie; revocable; no cookie cache, so revocation is immediate                |
| Identity        | One immutable **GlowID** per Client or Professional, chosen at email signup or generated for legacy and social flows |
| Authorization   | Permissions per role (`permissions.ts`) + ownership checks + verified-email gate, in handlers/services               |
| Rate limiting   | Better Auth's DB-backed limiter for `/api/auth/*`; an atomic Postgres limiter for `/api/v1/*` (`rate_limits`)        |
| Email           | Provider abstraction: Resend (when configured), in-memory capture in tests, never real email in tests                |
| Audit           | Append-only `audit_logs`; critical writes are transactional, observational ones best-effort                          |

## Registration

`POST /api/auth/sign-up/email`

```json
{
  "name": "Alex Doe",
  "email": "alex@example.com",
  "password": "…",
  "accountType": "CLIENT",
  "glowId": "studio_arc"
}
```

- `accountType` is `CLIENT` or `PROFESSIONAL` and is **required**. The body is a
  strict object: `role`, `status`, `emailVerified`, ids and any other key are
  rejected with 400 (never silently ignored). `ADMIN` is not a valid value.
- The role is written by a server-side hook from the validated `accountType`
  (`databaseHooks.user.create.before`), not from the raw body. A second check in the
  same hook refuses any role that is not `CLIENT` or `PROFESSIONAL`.
- Password policy (`password-policy.ts`): 10 to 128 characters, no composition
  rules, rejected (never truncated) if too long, a common-password list, not a
  single repeated character, must not contain the email's local part (4+ chars).
  Hashing is Better Auth's scrypt.
- A verification email is sent. The user is signed in immediately (their cookie is
  set) but is **unverified** until they click the link.
- The response is `{ "user": {…} }`. The session token is stripped from the JSON
  (the HttpOnly cookie is the credential).
- Emails are normalised to lower case; a duplicate (any letter case) is refused with
  a 4xx and creates nothing (tested).
- **Known limitation: registration reveals whether an email is already registered**
  (the duplicate is a distinct 4xx). Better Auth only hides this when it also blocks
  sign-in for unverified users, which this product deliberately does not do (an
  unverified user may sign in to resend the link). Mitigation: sign-up is limited to
  5 per 10 minutes per client IP. Resend-verification and password-reset requests do
  **not** reveal existence (identical responses; tested).

Email signup with a selected GlowID claims the lowercase handle in the same
transaction as the credential and the role profile. The existing global unique
and lowercase format constraints enforce exclusivity. The web flow requires a
handle. Older callers that omit the field and social account setup keep the
generated fallback. The separate availability endpoint reads current ownership
and returns suggestions without inserting rows.

### What an unverified user may do

Sign in, `GET` their own state (`/users/me`, `/clients/me`, `/professionals/me`,
`/glow-id/me`), resend the verification email. Every **write** to profile or
account data returns `403 EMAIL_NOT_VERIFIED` until the email is confirmed.
A Professional cannot publish a profile with an unverified email.

## Email verification, resend, reset, change

| Flow            | Endpoint                                                               | Notes                                                                                             |
| --------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Verify          | `GET /api/auth/verify-email?token=…&callbackURL=…` (link in the email) | Redirects to the validated `callbackURL`; default `${origin}/email-verified`. Single use, 1 hour. |
| Resend          | `POST /api/auth/send-verification-email`                               | Same response for unknown and known addresses (no enumeration); rate limited 5/hour/IP.           |
| Request reset   | `POST /api/auth/request-password-reset`                                | Same response whether or not the address exists.                                                  |
| Reset           | `POST /api/auth/reset-password`                                        | Body `{ token, newPassword }`. Token single use, 1 hour. **All sessions are revoked.**            |
| Change password | `POST /api/auth/change-password`                                       | Needs the current password. `revokeOtherSessions` is forced on by a server hook.                  |

The reset link in the email points directly at the **frontend**:
`${BETTER_AUTH_URL}/reset-password?token=…`. Any client-supplied redirect for resets
is ignored. The page must `POST` the token and new password to
`/api/auth/reset-password`.

Reusing the current password returns `400 PASSWORD_UNCHANGED`. The reset link
and existing sessions stay valid so the user can retry with a different password.

Redirect targets (`callbackURL`, `redirectTo`, `errorCallbackURL`) are validated by
Better Auth against `trustedOrigins` (the frontend origin only). An off-site target
is rejected with 403; there is no open redirect (tested).

## Sessions and cookies

| Setting      | Value                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------- |
| Cookie name  | `styleup.session_token`; in production `__Secure-styleup.session_token`                   |
| Flags        | `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production, **no `Domain`** (host-only) |
| Lifetime     | 7 days, refreshed at most once per day                                                    |
| Cookie cache | Disabled: every request reads the session row, so revocation and disabling are immediate  |
| Storage      | Only the cookie. Never `localStorage`/`sessionStorage`; the frontend must not read tokens |

Endpoints: `GET /api/auth/get-session`, `GET /api/auth/list-sessions`,
`POST /api/auth/revoke-session` (`{ token }`), `POST /api/auth/revoke-other-sessions`,
`POST /api/auth/revoke-sessions`, `POST /api/auth/sign-out`.

Tampered, unsigned or expired cookies are treated as no session (tested). A session
for an account whose `status` is `disabled` is rejected by `getSessionUser` and
cannot be created at all.

**Known limitation:** `get-session` and `list-sessions` return session `token`
values in their JSON (Better Auth's design; `revoke-session` needs them). A token
without its signed cookie authenticates nothing, and these endpoints require a
valid cookie, so this exposes no more than the cookie itself would. The frontend
must not store or log them. The sign-up/sign-in/verify responses have the token
removed.

## CSRF and origin

- Better Auth's origin check and CSRF protection are **pinned on**
  (`disableOriginCheck: false`, `disableCSRFCheck: false`); Better Auth otherwise
  skips them under `NODE_ENV=test`.
- `createRouteHandler` applies the same origin check to every non-safe `/api/v1`
  method. A write with a foreign `Origin`, or with none, is 403.
- `trustedOrigins` is exactly the origin of `BETTER_AUTH_URL`. No wildcard, no CORS
  headers anywhere; a cross-origin preflight is not approved.
- Verified **through the real frontend proxy** (see "Proxy verification").

## Google sign-in (optional)

Enabled only when **both** `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set
(setting one is a startup validation error). With neither, the provider is absent
and `POST /api/auth/sign-in/social` answers 4xx.

Security decisions:

- **No implicit linking.** `disableImplicitLinking: true`. Signing in with Google
  for an email that already has a StyleUp account is refused (`account not linked`,
  401), whatever Google says about the email. A signed-in user can link Google
  explicitly via `POST /api/auth/link-social`. (Tested.)
- Email verification state is taken from Google's claim, never assumed true.
- A **new** Google user is created as `CLIENT` with **no GlowID and no profile**.
  Until they choose an account type, every Client/Professional endpoint returns
  `403 ONBOARDING_REQUIRED`, and `GET /users/me` reports
  `onboarding.accountTypeRequired: true`.
- The choice is `POST /api/v1/users/me/onboarding` `{ "accountType": "CLIENT" | "PROFESSIONAL" }`.
  It is not a role-change endpoint: it works **once**, only for accounts with no
  identity and no password credential, locks the user row, and refuses `ADMIN`.
  Two concurrent calls: exactly one wins (tested).
- Redirect targets are validated as above.

**Google Cloud Console setup (not done; no Google resources were created):**

1. Create (or choose) a project; configure the OAuth consent screen (External;
   scopes `openid`, `email`, `profile`).
2. Create an OAuth client ID of type **Web application**.
3. Authorized JavaScript origins: the frontend's public origin, for example
   `http://localhost:3010` and your production origin.
4. Authorized redirect URI: `${BETTER_AUTH_URL}/api/auth/callback/google`. This is
   the **frontend** origin, because the browser reaches the backend through the
   proxy. Example: `http://localhost:3010/api/auth/callback/google`.
5. Put the client ID and secret into `backend/.env.local` as `GOOGLE_CLIENT_ID` /
   `GOOGLE_CLIENT_SECRET`. Every environment needs its own redirect URI.

**Status: externally unverified.** The code path is tested with a simulated Google
(`verifyIdToken`/`getUserInfo` replaced; real Google was never contacted). The
authorization-code redirect flow (`/sign-in/social` → Google → `/callback/google`)
has not run end to end and needs real credentials.

## Email

`src/infrastructure/email` selects a transport:

| Condition                                 | Transport                                                     |
| ----------------------------------------- | ------------------------------------------------------------- |
| `RESEND_API_KEY` **and** `EMAIL_FROM` set | Resend (`fetch` to `api.resend.com`, 10 s timeout)            |
| `NODE_ENV=test`                           | In-memory mailbox (`testMailbox`); nothing leaves the process |
| Development, nothing configured           | Warns, sends nothing, logs no content                         |
| Production, nothing configured            | Send fails; the failure is logged **without** address or link |

A failed send never fails the HTTP request (and never reveals whether an address
exists). Provider response bodies are not logged.

**Status: externally unverified / pending configuration.** No real email was sent.
To enable: create a Resend account (paid beyond the free tier), verify a sending
domain (SPF/DKIM/DMARC DNS records), create an API key, set `RESEND_API_KEY` and
`EMAIL_FROM` (`StyleUp <no-reply@your-domain>`). Until then, in production nobody
can receive verification or reset emails.

## Authorization

```
requireUser → requireVerifiedUser → requireRole → requirePermission (+ verified)
getSessionUser            optional auth: AuthUser | null
assertOwnership           ownership of a record loaded by ID
```

`AuthUser = { id, role, emailVerified }`. Handlers ask for a **permission**; the
matrix is one file, `modules/auth/permissions.ts`.

| Permission                    | CLIENT | PROFESSIONAL | ADMIN |
| ----------------------------- | :----: | :----------: | :---: |
| `account.read`                |   ✓    |      ✓       |   ✓   |
| `account.update`              |   ✓    |      ✓       |   ✓   |
| `glowid.read` (own GlowID)    |   ✓    |      ✓       |       |
| `client_profile.manage`       |   ✓    |              |       |
| `professional_profile.manage` |        |      ✓       |       |
| `waitlist.manage`             |   ✓    |      ✓       |       |
| `admin.users.read`            |        |              |   ✓   |
| `admin.users.disable`         |        |              |   ✓   |

Phase 06 exposes user listing, user details and account disabling to verified
administrators. Follow the [first administrator procedure](security.md#provision-the-first-administrator)
for role provisioning.

An unrecognised role fails closed (treated as no session).

### Endpoint access matrix (all tested)

| Endpoint                                                  | Guest |         Client         |    Professional     |   Admin    |
| --------------------------------------------------------- | :---: | :--------------------: | :-----------------: | :--------: |
| `GET /glow-id/{id}`, `GET /professionals/{id}` (public)   |   ✓   |           ✓            |          ✓          |     ✓      |
| `GET /users/me`                                           |  401  |           ✓            |          ✓          |     ✓      |
| `PATCH /users/me`                                         |  401  |       ✓ verified       |     ✓ verified      | ✓ verified |
| `POST /users/me/onboarding`                               |  401  | 409 unless social-only |        same         |    403     |
| `GET /glow-id/me`                                         |  401  |           ✓            |          ✓          |    403     |
| `GET/PATCH /clients/me`                                   |  401  |           ✓            |         403         |    403     |
| `GET/PATCH /professionals/me`                             |  401  |          403           |          ✓          |    403     |
| `GET /worlds`, `GET /worlds/{slug}` (public)              |   ✓   |           ✓            |          ✓          |     ✓      |
| `POST/DELETE /worlds/{slug}/waitlist`, `GET /waitlist/me` |  401  |  ✓ (writes verified)   | ✓ (writes verified) |    403     |

## GlowID

- A new GlowID uses 3–30 lowercase letters, digits, periods, underscores or
  hyphens and starts with a letter or digit. Signup validates the canonical
  form and rejects reserved names. The database uniqueness constraint applies
  to Clients and Professionals together. Existing 31- and 32-character IDs
  still resolve.
- Credential signup with a selected handle inserts the GlowID and the role
  profile inside Better Auth’s registration transaction. A collision returns
  `409 GLOW_ID_TAKEN` and the entire signup rolls back.
- Legacy email callers can omit `glowId`. They keep the generated fallback and
  first-use repair. Social-only accounts choose an account type first. The
  fallback creates a ten-character random identifier and retries collisions
  through the existing unique index.
- The `glow_ids_protect` trigger and runtime grants keep the public identifier
  immutable. The share URL uses `/glowid/<glowId>`. The Professional vanity URL
  uses `/p/<slug>` with the selected handle when the slug format permits it
  or a generated `pro-` alias.

## Profiles

Both profile tables default `is_public = false`.

- **Client**: `displayName`, `bio` (≤500), `city`, `isPublic`. `history` is
  `{ "available": false, "items": [] }`: a prepared structure with no data, nothing
  fabricated. `PATCH` is a strict partial object, non-empty.
- **Professional**: `displayName`, `bio`, `businessName`, `websiteUrl` (https only,
  no credentials), `timezone` (Intl-validated, canonicalised), `isPublic`.
- **Public responses are explicit allowlists** (`glow-id.public.ts`,
  `professionals.dto.ts`): no email, user id, internal ids, session or history data.
  A private, unpublished, disabled or unknown profile is a uniform `404` (same body
  apart from the request id).
- **Publishing a Professional** needs `profile_basics` (display name and a non-empty
  bio) and a verified email, else `422 PROFILE_INCOMPLETE` listing the missing
  steps. While public, an update that would drop below that is also refused.
- **Onboarding completeness** (`GET /professionals/me` → `onboarding`) is derived
  from real rows on every call, never stored. `world_joined`, `service_added`,
  `location_added`, `working_hours_set` are reported but **not required to
  publish** in this phase (those features arrive later).

## Account lifecycle

`modules/auth/account-lifecycle.service.ts` implements the administrator disable transaction.

- `disableAccount({ actor, targetUserId, reason?, requestId? })` requires
  `admin.users.disable`, refuses both self-disable and other administrator targets, and in one transaction locks the
  user, sets `status = disabled`, deletes every session and writes the audit row.
  Idempotent (a repeat writes no second audit row). If the audit insert fails,
  everything rolls back (tested with a failing trigger).
- `reactivateAccount` reverses the status and audits.
- Accounts are never hard-deleted (no DELETE on `users` for the runtime role;
  `delete-user` is off in Better Auth, tested). The reason text is **not** stored in
  audit metadata, only `hasReason`.
- A disabled user's existing cookies stop working at once, and new sign-in is 403.
  Their public profile and GlowID return 404.

## Audit

Actions written: `account.registered`, `account.onboarded`, `account.disabled`,
`account.reactivated`, `auth.signed_in`, `auth.email_verified`,
`auth.password_changed`, `auth.password_reset`, `session.revoked`.

- State-changing, critical events (`onboarded`, `disabled`, `reactivated`) are
  written **inside** the transaction with the change.
- Observational events (sign-in, registration, password change/reset, verification,
  revocation) are best-effort: a failed write is logged and never blocks sign-in
  (tested with a failing trigger).
- Metadata is small and non-sensitive. A test scans every row for passwords, reset
  tokens, session tokens, email addresses and cookie names.
- Table is append-only (trigger) and the runtime role has SELECT/INSERT only.

## Rate limiting

**Auth routes** use Better Auth's limiter with `storage: "database"` (the
`rate_limits` table). It is atomic (compare-and-set), so concurrent requests share
one counter (40 parallel requests → exactly the limit allowed; tested). Key:
`<client ip>|<path>`. Limits (per IP and path; multiply with `AUTH_RATE_LIMIT_SCALE`,
0.1–10, default 1):

| Path                      | Limit       | Path                       | Limit       |
| ------------------------- | ----------- | -------------------------- | ----------- |
| `/sign-up/email`          | 5 / 10 min  | `/change-password`         | 5 / 10 min  |
| `/sign-in/email`          | 10 / 1 min  | `/revoke-*`                | 20 / 1 min  |
| `/sign-in/social`         | 20 / 10 min | `/get-session`             | 300 / 1 min |
| `/callback/*`             | 30 / 10 min | everything else            | 100 / 1 min |
| `/request-password-reset` | 5 / 1 hour  | `/send-verification-email` | 5 / 1 hour  |
| `/reset-password`         | 10 / 10 min | `/verify-email`            | 20 / 10 min |

**Application routes** (`/api/v1/*`): `createDatabaseRateLimiter` does an atomic
`INSERT … ON CONFLICT DO UPDATE` on the same table with keys `app:<scope>:<id>`.
Public reads: 120/min per IP. Account reads: 300/min per user. Account writes:
30/min per user. A 429 carries `Retry-After`.

Not trivial to lock out: limits are per client, so one attacker cannot lock another
IP out (tested). The [rate-limit cleanup job](database.md#production-background-jobs)
removes stale Better Auth and application records in bounded batches.

### Trusted client IP: read this before deploying

The backend passes only the address from a validated gateway assertion to
Better Auth. The shared IP fallback remains rate-limited. Follow the
[Vercel ingress verification checklist](security.md#trusted-client-ip-and-backend-ingress)
before launch.

## Environment

All optional groups are validated when first used; the app starts without them.

| Variable                                   | Purpose                                                              |
| ------------------------------------------ | -------------------------------------------------------------------- |
| `BETTER_AUTH_URL`                          | The **frontend's** public origin (cookies, CSRF, links, GlowID URLs) |
| `BETTER_AUTH_SECRET`                       | ≥ 32 chars. Rotating it invalidates all sessions                     |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Both or neither                                                      |
| `RESEND_API_KEY`, `EMAIL_FROM`             | Both or neither                                                      |
| `STYLEUP_PROXY_SECRET`                     | Server-only shared gateway key, 32 random bytes encoded as hex       |
| `AUTH_RATE_LIMIT_SCALE`                    | Multiplier for auth limits (0.1–10)                                  |

## Deployment

- **Local:** frontend `:3010` and backend `:3001`;
  `BETTER_AUTH_URL` = the frontend origin you browse; `BACKEND_INTERNAL_URL` in the
  frontend = `http://localhost:3001`. Change the frontend port → change
  `BETTER_AUTH_URL` and the Google redirect URI with it.
- **Two Vercel projects:** frontend sets `BACKEND_INTERNAL_URL` to the backend
  HTTPS project URL. Configure the same server-only proxy key on both projects.
  The backend sets `BETTER_AUTH_URL` to the frontend's production origin.
  Preview deployments have changing origins, so auth writes on previews need
  `BETTER_AUTH_URL` set per preview.
- Production cookies are `Secure`: serve both over HTTPS.

## Least-privilege database role

`scripts/sql/runtime-role.sql` defines the `styleup_runtime` group role with exactly
the grants Phase 02 needs: no DELETE on `users`, SELECT/INSERT only on `glow_ids` and
`audit_logs`, SELECT on `beauty_worlds`, no DDL, no `drizzle` schema, no sequences, and
no access to any other table. The login role `styleup_app` is a member (not a
superuser, not an owner, no createrole/createdb/bypassrls/replication).
`tests/db/runtime-role.test.ts` proves it on a throwaway database.

**Status: applied to Neon (2026-12-14, with explicit approval) and verified there.**

| Connection       | Variable                                          | Role           | Used by                               |
| ---------------- | ------------------------------------------------- | -------------- | ------------------------------------- |
| Runtime (pooled) | `DATABASE_URL`                                    | `styleup_app`  | The running API (`getDb()`)           |
| Owner (direct)   | `DATABASE_MIGRATION_URL`, `DATABASE_URL_UNPOOLED` | `neondb_owner` | `db:migrate`, `db:seed`, role changes |

The runtime code reads only `DATABASE_URL`; `drizzle.config.ts` and `scripts/db-seed.ts`
resolve `DATABASE_MIGRATION_URL`, then `DATABASE_URL_UNPOOLED`, then `DATABASE_URL`, so
they keep using the owner. The runtime URL uses `sslmode=verify-full`.

What was verified on Neon (read-only or rolled back; no data was changed): the target
was `neondb` on PostgreSQL 18.7 with the Phase 01 schema; before and after snapshots
(row counts, constraint/index/trigger counts, column fingerprint) are identical; the
runtime role connects through the pooled and direct endpoints; the privilege matrix
(23 tables x 7 privileges, via `has_table_privilege`) equals the script exactly;
15 destructive statements (DROP, TRUNCATE, ALTER, CREATE, DELETE/UPDATE on protected
tables, reads of ungranted tables and of `drizzle`, CREATE ROLE, DROP TRIGGER) were each
refused with `42501` inside a rolled-back transaction; the required inserts into
`rate_limits` and `audit_logs` worked and were rolled back; and the real backend, run
against Neon with the restricted role, served `/api/health`, `/api/v1`, the public
GlowID and professional lookups (404 for unknown), `/users/me` (401 without a cookie),
`get-session` and a sign-in for an unknown user (401) with no error-level log lines.
Those requests left three transient `rate_limits` counter rows; no user, session,
profile or audit row exists. Registration was deliberately **not** run on Neon.

Operating it:

- **New table or privilege:** add the grant to `runtime-role.sql` in the same change as
  the module, and re-run the file **as the owner** (safe; it resets the group role's
  grants to exactly the file). A table with no grant is unreachable by the app.
- **Rotate the password:** as the owner, `ALTER ROLE styleup_app PASSWORD '<new>'`, then
  update `DATABASE_URL` in the environment and redeploy. The password lives only in
  `.env.local` and the hosting provider's secret store.
- **Read-only audit of the grants:** as the owner, `SELECT table_name, privilege_type
FROM information_schema.role_table_grants WHERE grantee = 'styleup_runtime'`.
- **A migration that adds a table must also grant it**, or the API cannot see it.
- The Neon console may not list a role created in SQL with a resettable password; manage
  it with SQL as above.
- A backup of the previous `.env.local` (`.env.local.pre-runtime-role.bak`, mode 600,
  git-ignored) contains the former owner-only `DATABASE_URL`. Delete it once you have
  confirmed the setup; it holds a credential.

**This does not mitigate** the client-IP issue below or any application-level flaw: it
limits what a database-level compromise of the API can do (no schema changes, no deleting
users, no rewriting or deleting audit history, no reading tables it was never granted).

## Verification

Run on a throwaway PostgreSQL 18.7 (never Neon): `npm run test:db` ran 249 tests in 13
files (0 skipped), covering registration, sessions, email flows, security controls,
RBAC and profiles, identity provisioning, simulated Google, audit and lifecycle, log
hygiene and the runtime role, plus the 68 Phase 01 integrity, booking and seed tests.
The offline suites (`npm test`: 176 tests) run without a database; **`npm run check`
alone skips the database tests**, so it is not evidence that the auth flows work.
`tests/proxy/verify-proxy.mjs` checks the same-origin proxy against real production
builds. Real third-party services were **not** exercised: Google OAuth, Resend
delivery, and the Vercel client-IP chain remain unverified.

### Proxy verification

```bash
# 1. echo mode: what does the frontend forward?
PORT=3001 node tests/proxy/echo-backend.mjs &            # stand-in backend
(cd ../frontend && BACKEND_INTERNAL_URL=http://127.0.0.1:3001 npm run build && npx next start -p 3010) &
node tests/proxy/verify-proxy.mjs --mode=echo
# 2. real mode: stop the echo server, start the backend against a THROWAWAY database
DATABASE_URL=… DATABASE_URL_UNPOOLED=… DATABASE_MIGRATION_URL=… \
  BETTER_AUTH_URL=http://localhost:3010 npx next start -p 3001 &
node tests/proxy/verify-proxy.mjs --mode=real
```

Never point the real-mode backend at a database holding real data: it registers
users and hits rate limits. `FINDING` lines are known limitations of the topology,
not failures.
