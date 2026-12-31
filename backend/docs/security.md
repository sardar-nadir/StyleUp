# Security

This describes the controls implemented through Phase 07. See the
[backend handover](handover.md) for launch checks and verification status.
Neon has five applied migrations through Phase 07. Phase 07 tests use disposable
PostgreSQL. The R2 lifecycle was previously verified on the configured US
endpoint from localhost. Production proxy forwarding, Google OAuth and Resend
delivery require deployment-specific verification.

`EMAIL_VERIFICATION_REQUIRED` defaults to `true`. Setting it to `false` gives
Clients and Professionals access to verification-gated features before they
prove email ownership. The stored verification status, administrator checks,
social account linking, ownership checks and signed proxy continue to apply.
Restore the default once the email provider works. See the
[deployment guide](render-deployment.md#environment-variables).

Phase 03 service, working hours and exception mutations require a verified
Professional, enforce record ownership, and audit writes in the same
transaction. Public service responses are limited to active services in
booking-enabled Worlds on active, published profiles. Exception notes are
owner-only and excluded from audit metadata. Service deactivation preserves
booking snapshots and Look references. Schedule mutations leave booking rows
intact. Phase 03 runtime grants are versioned in `scripts/sql/runtime-role.sql`
and require explicit approval before being applied to Neon.

Status meanings:

- **Active**: in effect now and covered by a test or build check.
- **Ready**: implemented, but nothing calls it yet.
- **Pending**: not implemented.

## Active

| Control                     | Detail                                                                                                                                                                                                                                                                                              |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Security headers            | CSP, HSTS, nosniff, frame denial, Referrer-Policy, Permissions-Policy, COOP. No `X-Powered-By`.                                                                                                                                                                                                     |
| Safe errors                 | Unknown errors return a generic 500 with a request ID. No stack traces or database messages.                                                                                                                                                                                                        |
| Server boundary             | `server-only` fails the build if a Client Component imports server code.                                                                                                                                                                                                                            |
| Secret handling             | `.env*` ignored; env errors name variables without values.                                                                                                                                                                                                                                          |
| Log hygiene                 | Sensitive keys redacted; query parameters and Postgres row details dropped from errors.                                                                                                                                                                                                             |
| Caching                     | Wrapped API responses default to `Cache-Control: no-store`.                                                                                                                                                                                                                                         |
| Lint rules                  | `no-explicit-any`, `no-console`, `react/no-danger`, no `sql.raw`.                                                                                                                                                                                                                                   |
| Role protection             | Strict registration body (`accountType` only), role written by a server hook, `ADMIN` unreachable; mass-assignment payloads rejected on every endpoint; tested.                                                                                                                                     |
| Disabled accounts           | New sessions refused (403); existing sessions deleted in the same transaction and rejected by `getSessionUser`; tested on a real database.                                                                                                                                                          |
| Origin checks               | Better Auth origin and CSRF checks pinned on (otherwise skipped under `NODE_ENV=test`); verified through the real frontend proxy.                                                                                                                                                                   |
| Authentication              | Email/password (scrypt), password policy, verification, reset (single use, 1 h, revokes all sessions), change password (revokes other sessions).                                                                                                                                                    |
| Sessions                    | HttpOnly, `SameSite=Lax`, host-only, `Secure`+`__Secure-` in production, 7 days, no cookie cache; tampered/expired cookies rejected; token stripped from sign-in/sign-up responses.                                                                                                                 |
| Authorization               | Permission matrix, verified-email gate, ownership; Client/Professional/Admin separation tested end to end.                                                                                                                                                                                          |
| No account linking takeover | `disableImplicitLinking`: Google never joins an existing account on its own. Simulated provider only.                                                                                                                                                                                               |
| No open redirects           | Off-site `callbackURL`/`redirectTo` is 403; reset links bypass client redirects entirely.                                                                                                                                                                                                           |
| Rate limiting               | Shared, atomic, database-backed limits for `/api/auth/*` and `/api/v1/*`; 40 concurrent requests allow exactly the limit; `Retry-After`; forged multi-entry `X-Forwarded-For` cannot pick a bucket.                                                                                                 |
| Audit                       | Registration, sign-in, verification, password change/reset, revocation, onboarding, disable/reactivate; no secrets in rows; transactional for state changes.                                                                                                                                        |
| Public profiles             | Private by default; explicit field allowlists; unknown/private/disabled are indistinguishable 404s.                                                                                                                                                                                                 |
| Email abstraction           | Provider interface; tests use an in-memory mailbox; failures never reveal or log addresses or links.                                                                                                                                                                                                |
| Log hygiene (auth)          | Auth requests log the path only (query strings carry tokens); asserted in a test.                                                                                                                                                                                                                   |
| Frontend boundary           | Frontend lint forbids server packages and non-public `process.env`; proven with a violation file.                                                                                                                                                                                                   |
| Least-privilege DB role     | The API connects to Neon as `styleup_app` (member of `styleup_runtime`): no DDL, no DELETE on users, SELECT/INSERT only on `glow_ids` and `audit_logs`, no `drizzle` schema. Verified on Neon (grant matrix, 15 refused destructive statements, working app). Migrations keep the owner connection. |

## Ready

These protect nothing until a feature uses them.

| Control           | Where                         | What a feature must do                                                                                                |
| ----------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| CSRF origin check | `createRouteHandler`          | Use the wrapper for every route.                                                                                      |
| Authentication    | `modules/auth/session`        | `requireUser` / `requireVerifiedUser` / `requirePermission` in each protected handler (used by every Phase 02 route). |
| Ownership         | `assertOwnership`             | Check every record loaded by ID (no ID-addressed private records exist yet).                                          |
| Admin lifecycle   | `account-lifecycle.service`   | The verified administrator disable endpoint calls `disableAccount`.                                                   |
| Input validation  | `readJsonBody`, `parseInput`  | Use strict schemas; size limit is 100 KB.                                                                             |
| Rate limiting     | `createRouteHandler` option   | Supply a limiter. See below.                                                                                          |
| Upload policy     | `modules/media`, `storage/r2` | Authorize, validate, then verify. See below.                                                                          |
| Pagination limits | `server/http/pagination`      | Page size is capped at 50; sort fields are allow-listed.                                                              |

## Database controls (verified by `tests/db` on a local PostgreSQL)

| Control                 | Mechanism                                                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| No double booking       | `bookings_no_overlap` exclusion constraint (see [database.md](database.md))                                      |
| Cross-tenant references | Composite foreign keys: a service, Look or booking cannot reference another professional's rows                  |
| Immutable GlowID        | Trigger `glow_ids_protect`                                                                                       |
| Tamper-evident audit    | Append-only triggers on `audit_logs`; actor FK is RESTRICT                                                       |
| Private media           | `media_assets.visibility` defaults to `private`, status to `pending`                                             |
| Private profiles        | `is_public` defaults to false on both profile tables                                                             |
| Money and time sanity   | Check constraints on price, duration, currency and time order                                                    |
| Safe seeds              | World seed never changes capability flags; fixtures need two opt-ins and create no credentials                   |
| Test-database guard     | `test:db` refuses without `TEST_DATABASE_ALLOW_RESET=true`, a URL equal to any app URL, or a name without "test" |

Triggers and constraints are bypassable by a database superuser or table owner,
so the runtime role must not be either; it is neither (see the Active table).

SQL injection: Drizzle parameterises values. This holds as long as queries are
built with Drizzle or its `sql` template, never by concatenating strings.

XSS: React escapes output. Also validate user-supplied URLs (allow only `https:`)
before using them in `href` or `src`.

## Pending and known limitations

Needed before launch:

1. **Verify the deployed gateway and platform firewall.** The real local proxy
   regression covers forged single and multi-value headers, the shared fallback,
   direct-origin denial, cookies and CSRF. Follow
   [the deployment checklist](#trusted-client-ip-and-backend-ingress) before
   trusting Vercel client IPs in production.
2. ~~Least-privilege runtime role~~ **Done 2026-12-14**: applied to Neon and verified
   (see [authentication.md](authentication.md#least-privilege-database-role)). Still
   open: delete `.env.local.pre-runtime-role.bak`, and re-run the script whenever a
   phase adds tables the API uses.
3. **Email delivery**: nothing real was sent. Needs a Resend account, a verified
   sending domain (SPF/DKIM/DMARC), `RESEND_API_KEY` and `EMAIL_FROM`. Until then,
   production users cannot receive verification or reset emails.
4. **Google OAuth**: needs a Google Cloud project, consent screen and OAuth client
   with the redirect URI `${BETTER_AUTH_URL}/api/auth/callback/google`; the real
   redirect flow has never run.
5. **Live upload verification**: the `styleup-media` US endpoint passed
   browser PUT and GET from localhost, verification and metadata stripping,
   private reference access, expired signed GET rejection and orphan cleanup.
   Verify CORS from the production frontend origin before launch.
6. **R2 setup**: confirm public bucket endpoints are disabled, set the staging
   lifecycle rule, and schedule the cleanup job.
7. **Database**: `sslmode=verify-full`, backups.
8. **Privacy**: GlowID, photos and location are personal data. Define consent,
   retention, deletion and export. Strip EXIF (including GPS) from images.
9. **Pending-booking expiry**: deploy the scheduler described in [database.md](database.md#phase-05-deployment). Booking creation recovers stale overlapping holds independently.

Known limitations (accepted for now, documented):

- **Email enumeration at registration.** A duplicate email is a distinct 4xx.
  Resend-verification and reset requests are uniform. Mitigation: sign-up limited
  to 5 per 10 minutes per IP.
- **Session tokens in `GET /api/auth/get-session` and `list-sessions` responses**
  (Better Auth design; `revoke-session` needs them). Useless without the signed
  cookie; the frontend must not store or log them.
- **Provisioning is not atomic with user creation** (Better Auth runs its
  after-create hook post-commit). A failure leaves a user without an identity, which
  is repaired on first use for password accounts; tested.
- **Database rate limiter cost.** Every limited request uses the shared database.
  The bounded maintenance job removes stale auth and application rows outside
  the request path.
- **Unverified users can sign in** (needed to resend the link); every write and
  publishing is gated on `emailVerified`.
- **`update-user` (Better Auth) stays mounted** for `name` and `image`; `role` and
  `status` are not writable (tested). `image` is stored but nothing renders it yet:
  validate it when avatars arrive.
- Better Auth's `change-email` and `delete-user` are **off** (tested); keep them off
  until an explicit design exists (account deletion must be anonymisation, not delete).

Hardening to schedule:

- Nonce-based CSP. The current policy allows inline scripts and styles, which
  weakens XSS protection. Nonces need a proxy and dynamic rendering of all pages.
- Malware scanning and content moderation for uploads.
- Error monitoring and alerting. Errors that Next.js logs itself (for example
  during Server Component rendering) bypass the log serializer.
- Dependency and secret scanning in CI.

## Phase 04A media controls

- The backend signs a staging-only PUT with exact content type and byte length
  and `If-None-Match: *`. It verifies a bounded GET of the uploaded bytes,
  checks the real format and decoder input dimensions, and re-encodes to a
  separate key with a maximum 1920 px edge. The new object omits EXIF/GPS
  metadata. Only verified canonical keys can receive download URLs. Signed
  URLs are bearer credentials and must stay out of logs and analytics.
- Client references are always private. Guest access also requires a verified
  portfolio asset marked public and an active, published professional profile.
  API responses and R2 objects use `no-store`. This avoids stale public copies
  after deletion or unpublishing. Public CDN caching can be reconsidered with
  immutable delivery keys, explicit purge and a separate public delivery path.
- PostgreSQL serializes upload reservations and paid budget decisions. Storage
  accounting covers the original and a maximum-size optimized output until
  actual sizes and deletion results are known. The daily check counts committed
  authorizations, including failed or deleted uploads, in UTC. Shared
  PostgreSQL-backed rate limiters also restrict route bursts. A separate
  monthly ledger survives Better Auth's rate-limit pruning.
- Authorizing an upload charges two Class A units and one Class B unit to the
  local budget. This estimates one direct PUT and prepays one verification
  GET/PUT pair in the same UTC month. Retries charge a new pair before sending
  requests. Each signed download charges one Class B unit. The backend also
  records dispatched GET, PUT and DELETE attempts separately for telemetry.
  SDK automatic retries are disabled. Deletion continues when budgets are
  exhausted and is an unmetered operation under R2's documented pricing.
  [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- Backend budgets cannot meter replayed direct requests, failures such as
  conditional PUT replays, requests made elsewhere with bucket access, or
  direct requests spanning the billing boundary. Budget counters are estimates
  and cannot guarantee zero charges. Monitor R2 usage and keep the bucket
  dedicated to StyleUp. Previously issued requests remain usable until expiry
  if their object is still present.
  [Cloudflare presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- Completion deletes the original upload as soon as the verified or rejected
  state is committed, so unprocessed bytes and their metadata do not wait for
  the cleanup. If that deletion fails, the cleanup removes the original later.
  The row keeps its staging reservation and cleanup time until the signed
  window plus a 15-minute grace period has passed: the signed URL stays valid
  until it expires, so a replay in that window can recreate the staging key,
  and the cleanup deletes it then. Quota stays reserved until then.
- An owner DELETE hides the asset immediately. Physical deletion is retried if
  storage fails and quota is held until deletion is confirmed. Schedule
  `npm run media:cleanup -- 25` every five minutes as `styleup_app`.
  Add an R2 lifecycle expiration rule only for `media/staging/` as a backstop
  for abandoned or late uploads. The job also removes orphaned canonical keys
  associated with interrupted verification. Monitor jobs and reconcile any
  objects from outside the managed workflow separately.
  [Cloudflare conditional operations](https://developers.cloudflare.com/r2/api/s3/conditional-operations/)

## Phase 04B Looks and GlowFeed

- A verified Professional can manage only their own Looks. The API checks World
  membership and capability, locks the professional profile for content
  mutations, and commits Look data, associations and audit together. PostgreSQL
  verifies media ownership and matching professional and World for service links.
- Public reads require published content, an active published Professional,
  enabled World content and an owned verified public portfolio image. Client
  appointment references, pending assets and private assets cannot be
  attached. Unlisted Looks are omitted from portfolio and feed listings.
- Content lists return media API paths only. Phase 04A checks visibility again
  before issuing a signed URL and applies the same budgets. Unpublishing or
  archiving a Look removes its content listing. A separately public media asset
  remains accessible under its own media policy while the profile is public.
- Archive preserves Look and booking references. The runtime role can update
  Looks and replace association rows through insert/delete grants. It cannot
  delete Look rows or update existing association rows. Phase 04B grants were
  applied and verified on Neon on 2026-12-15. The existing schema was preserved.

## Phase 04 deployment settings

In Cloudflare, confirm `styleup-media` grants Object Read & Write to the
configured S3 key pair for the correct account and bucket. Set
`R2_JURISDICTION=us` for this bucket. The default endpoint omits the
jurisdiction label. The other supported values are `eu` and `fedramp`.
In the bucket settings, verify the public development
URL is disabled and no public custom domain is attached. S3 object
credentials alone do not verify those dashboard settings.
[Cloudflare public bucket settings](https://developers.cloudflare.com/r2/buckets/public-buckets/)

Set the bucket's CORS policy to the exact browser origins. Use
`http://localhost:3010` for local testing and add the exact HTTPS frontend
origin when deployed. The frontend's `NEXT_PUBLIC_UPLOAD_ORIGIN` and
`NEXT_PUBLIC_MEDIA_BASE_URL` both use
`https://<R2_ACCOUNT_ID>.us.r2.cloudflarestorage.com` for this bucket.
Rebuild the
frontend after setting these values. Send the presigned PUT with the returned
`Content-Type` and `If-None-Match`, and let the browser set `Content-Length`
from the file. Direct R2 requests omit browser credentials.
[Cloudflare R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/)

```json
[
  {
    "AllowedOrigins": ["http://localhost:3010"],
    "AllowedMethods": ["PUT", "GET"],
    "AllowedHeaders": ["Content-Type", "If-None-Match"],
    "MaxAgeSeconds": 300
  }
]
```

Object keys are `media/staging/<owner-id>/<uuid>.<ext>` and
`media/verified/<owner-id>/<uuid>.<ext>`. The slash-delimited prefixes appear
when objects are written and require no folder creation.
[Cloudflare R2 objects and prefixes](https://developers.cloudflare.com/r2/objects/)

Schedule media cleanup using the [production background jobs](database.md#production-background-jobs)
runbook. As a separate Cloudflare backstop, add a one-day expiration rule scoped
to `media/staging/`.
[Cloudflare object lifecycles](https://developers.cloudflare.com/r2/buckets/object-lifecycles/)

## Trusted client IP and backend ingress

The frontend server forwards only the auth and versioned API prefixes. It strips
client-supplied IP and StyleUp gateway headers and signs the request method,
target path and query, timestamp and optional client IP. The backend checks the
signature and a 30-second clock window before running the API. It reuses the
verified identity for product rate limits and sets Better Auth's internal
rate-limit header itself. Local development and unsigned addresses use one
shared fallback bucket. The frontend sends a real IP only on Vercel with the
explicit trust switch enabled and a single valid platform address. Local
verification proves the gateway behavior through both production builds.
Vercel's header boundary still needs verification on the actual deployment.
[Vercel request headers](https://vercel.com/docs/headers/request-headers)

1. Generate one independent `STYLEUP_PROXY_SECRET` per environment using
   `openssl rand -hex 32`. Save the matching value as a server secret in both
   projects. Keep it out of browser bundles and request logs. Configure
   `BACKEND_INTERNAL_URL` as the HTTPS origin of the backend.
2. Where supported by the frontend host, create a source-IP rate-limit rule
   covering `/api/auth/*`. Start with a log action, then return 429 on abuse.
   Keep built-in DDoS mitigation enabled. On the backend, deny requests to
   `/api/auth/*` and `/api/v1` plus its subpaths when the proxy assertion
   header is absent, if the plan exposes that rule. The backend still validates
   the signature on every API request with the key configured. Keep
   `/api/health` as the only public backend liveness path. Prefer private
   backend ingress where the deployment plan supports it.
   [Vercel WAF custom rules](https://vercel.com/docs/vercel-firewall/vercel-waf/custom-rules)
3. Keep `STYLEUP_TRUST_VERCEL_IP=false` for initial deployment. On a protected
   staging deployment where Vercel is the ingress, set it to `true` and confirm
   that two known client networks use distinct buckets, header variations from
   one network do not affect its bucket, and direct unsigned requests fail.
   Confirm the same behavior on the final production topology before public
   launch. Check aggregated results rather than exporting raw IP keys. If the
   chain is unverified or ambiguous, leave the switch off and keep the firewall
   limits active. Shared fallback means one noisy source can throttle others
   until the window expires.
4. Use loopback for local requests. With no proxy secret, local handlers share
   the fallback. For local production smoke tests set the same test-only proxy
   secret on both apps and leave the platform trust switch off. The Render start
   command listens on all interfaces, so use isolated test data and credentials.

## Platform assumptions

- The production gateway relies on synchronized clocks and HTTPS between apps.
  API routes on the public Render service require authenticated proxy assertions.
- `BETTER_AUTH_URL` on the backend must be the **frontend's** public origin; the
  browser never talks to the backend directly. There is no CORS, by design.
- CSRF checks compare against `BETTER_AUTH_URL`. Set it per environment;
  preview deployments with changing URLs will otherwise reject writes.
- Webhook routes may set `csrf: false` only if they verify a signature.

- HSTS is sent with `includeSubDomains`. Confirm every subdomain of the
  production domain serves HTTPS before attaching it.

## Dependency verification

A scoped esbuild override removes the four audit findings introduced by Drizzle
Kit's development loader. Database migrations and the application builds were
verified with the override. Run `npm audit` in both apps when updating packages.
[esbuild advisory](https://github.com/advisories/GHSA-67mh-4wv8-2f99)

## Phase 05 appointment access

Active verified clients create appointments. Active verified participants can
read appointments and may transition them according to their role and the
appointment clock. Shareable booking entries return only public professional,
service and eligible location data. Full location snapshots, booking notes,
history and reference access are restricted to participants.

The client-scoped idempotency lock and unique key serialize retries. The schedule
lock and PostgreSQL exclusion constraint protect overlapping appointments across
locations and instances. Appointment snapshots, lifecycle history and the audit
event commit together. Expiry and confirmation contend on the same booking row.

Reference reads check the booking participant and the verified image at the
time of signing. Embedded and selected Look covers retain a media ID and title
snapshot, including after unpublishing or archive. Existing references block
asset deletion. R2 stays private. Treat signed download URLs as bearer access
until expiration and keep them out of logs and caches.

## Phase 06 discovery and administrator access

Discovery applies address opt-in before matching postal codes or using
coordinates. Private location labels are suppressed along with streets, postal
codes, coordinates and distances. City, region and country can still be used
for public search. Verified public portfolio media goes through the existing
signed-download route. Account sessions use server-verified role and status.

Administrator reads emit `admin.users_listed` and `admin.user_viewed` audit
events without search terms or email addresses. Disabling locks the target,
rejects administrator targets and commits account status, immediate session
revocation and one `account.disabled` audit event together. Repeats preserve
the original disabled timestamp. Bookings, media and GlowID records are kept.

### Provision an administrator

Confirm the designated operator controls the approved mailbox. For the
`styleuptech@gmail.com` account, have the operator register a dedicated Client
account with a password they choose and complete StyleUp's email verification
from that inbox.
If verification mail is unavailable, wait for working email delivery or use
the existing Google sign-in flow if configured and it produces a verified
account for that mailbox. Complete Client account selection before promotion.
If the address already belongs to an account, confirm the operator controls
its credentials and review linked providers before using it. Confirm ownership
out of band and check the exact email, UUID, `email_verified`, active status and
Client role through an approved owner lookup. Keep the owner connection outside
the app runtime.

After approval, connect `psql` to the verified production database and run the
transaction below with the exact mailbox and reviewed UUID. Exactly one row
indicates successful promotion. A zero-row result leaves the account unchanged
and requires review. The transaction revokes existing sessions and records
`account.admin_provisioned`. Have the operator sign in again and confirm
StyleUp opens `/admin`.

```sql
\prompt 'Verified account UUID: ' admin_user_id
\prompt 'Verified account email: ' admin_email
BEGIN;
SET LOCAL lock_timeout = '5s';
WITH promoted AS (
  UPDATE public.users
  SET role = 'ADMIN', updated_at = now()
  WHERE id = :'admin_user_id'::uuid
    AND email = lower(:'admin_email')
    AND role = 'CLIENT' AND status = 'active' AND email_verified
  RETURNING id
), revoked AS (
  DELETE FROM public.sessions s USING promoted p WHERE s.user_id = p.id
), audited AS (
  INSERT INTO public.audit_logs (action, resource_type, resource_id)
  SELECT 'account.admin_provisioned', 'user', id::text FROM promoted
)
SELECT id FROM promoted;
COMMIT;
```

## Phase 07 review coverage

| Area                             | Evidence and operating limits                                                                                                                                                                                                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication and authorization | Isolated registration, verification, reset, session, role, administrator and disabled-account suites exercise strict fields, origin checks, session revocation and privileged-target guards. Real proxy tests cover cookies and the request boundary.                                    |
| Ownership and disclosure         | Client and professional routes scope private records to owners or appointment participants. Public profile, feed and discovery queries use explicit fields and exclude hidden records. The media API checks verified state and visibility when it signs access.                          |
| SQL and least privilege          | Search terms, filters and cursors bind parameters. Isolated runtime-role tests verify app writes, protected booking snapshots and append-only audit and status history. Owner credentials stay out of the worker environment.                                                            |
| Booking and concurrency          | PostgreSQL excludes overlapping held appointments across locations. Concurrent tests cover slot races, stable idempotency, catalog and schedule revalidation, and expiry versus confirmation.                                                                                            |
| Media and resource budgets       | Test storage covers unsupported signatures, dimensions, exact stream size, per-user and global reservations, operation limits, concurrent authorization, referenced-image retention, and expiry and deletion retries. The R2 signer binds content length, type and conditional creation. |
| Errors, headers and credentials  | Production browser checks exercise CSP, framing denial and liveness. Sensitive bindings and gateway assertions stay out of application logs. The existing inline CSP policy remains a limitation for the eventual UI.                                                                    |

The media worker rechecks each cleanup candidate under a row lock before
deleting the expected key. Reservations release after successful deletion.
Concurrent booking and rate-limit maintenance use skip-locked batches.
Retain the existing upload cap, short expiries and staging lifecycle rule.
Requests made directly to R2, including rejected replays, can generate
provider-side usage that application counters cannot observe.
[Cloudflare presigned URL behavior](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
