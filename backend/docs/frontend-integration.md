# Frontend integration guide

For whoever builds the screens. No UI exists yet; this is the contract. Background
and security reasoning: [authentication.md](authentication.md). Machine-readable
contract for `/api/v1`: [openapi.yaml](openapi.yaml).

## Ground rules

1. **Call only your own origin.** `fetch("/api/auth/…")` and `fetch("/api/v1/…")`.
   The frontend server signs and forwards the requests. Use the frontend origin
   and let its gateway set the internal headers.
2. **The cookie is the session.** Send requests with `credentials: "same-origin"`
   (the default for same-origin `fetch`). It is HttpOnly: you cannot and must not
   read it. Do not keep any token in `localStorage`, `sessionStorage` or state.
3. **Writes must carry the browser's real `Origin`.** Normal `fetch` from your
   pages does this. Do not strip it, and do not proxy through a server action that
   re-sends without it.
4. **JSON in, JSON out.** `Content-Type: application/json`. Bodies are strict:
   unknown fields are rejected (422 on `/api/v1`, 400 on registration).
5. **Never trust the UI for authorization.** Hide what a role cannot do, but the
   server decides.
6. `GET` responses are `no-store`; do not rely on HTTP caching for account data.

## Frontend routes the backend links to

The backend builds absolute links from `BETTER_AUTH_URL`; these pages must exist:

| Route                     | Used by                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------- |
| `/email-verified`         | Landing page after the emailed verification link (the user is signed in).             |
| `/reset-password?token=…` | The reset email links straight here. The page asks for a new password and `POST`s it. |
| `/glowid/<glowId>`        | Public shareable profile (`shareUrl`). Fetch `GET /api/v1/glow-id/<id>`.              |
| `/p/<slug>`               | Professional vanity URL (`slugUrl`). Fetch `GET /api/v1/professionals/<slug>`.        |

Error redirects from verification arrive as `…?error=<CODE>` on the callback URL
(for example an expired link): show a "resend verification" action.

## Error handling

`/api/v1` failures: `{ "error": { "code", "message", "requestId", "details"? } }`.
Branch on `code`, show your own copy, and keep `requestId` for support.

`/api/auth` failures come from Better Auth: `{ "code": "…", "message": "…" }` with a
4xx status. Registration validation failures name the offending **fields** (never
values) in `message`. Gateway and oversized-body failures can use the versioned
error envelope under `/api/auth` as well.

| Code                  | HTTP | Meaning / what the UI does                                              |
| --------------------- | :--: | ----------------------------------------------------------------------- |
| `UNAUTHORIZED`        | 401  | No/expired session → go to sign-in                                      |
| `FORBIDDEN`           | 403  | Wrong role, or cross-origin write                                       |
| `EMAIL_NOT_VERIFIED`  | 403  | Show "verify your email" with a resend button                           |
| `ONBOARDING_REQUIRED` | 403  | Social sign-in without an account type → show the type picker           |
| `ALREADY_ONBOARDED`   | 409  | Type already chosen → go to the dashboard                               |
| `PROFILE_INCOMPLETE`  | 422  | `details[].path` lists unmet steps (for example `profile_basics`)       |
| `VALIDATION_ERROR`    | 422  | `details[]` has `{ path, message }` per field                           |
| `NOT_FOUND`           | 404  | Missing, private, unpublished or disabled: indistinguishable on purpose |
| `RATE_LIMITED`        | 429  | Honour the `Retry-After` header (seconds)                               |
| `PAYLOAD_TOO_LARGE`   | 413  | Body over the limit                                                     |

## Flows

The [endpoint inventory](handover.md#endpoint-inventory) groups the API by
screen or workflow. Real email verification and password recovery require
configured Resend delivery. Use the test mailbox in isolated integration tests.
Read `GET /api/v1/auth-policy` before showing a password recovery form. If
`passwordRecoveryAvailable` is false, explain that recovery is temporarily
unavailable. A reset request can also return `503 PASSWORD_RECOVERY_UNAVAILABLE`
if configuration changes after the form loads.

All examples use same-origin `fetch`. `post` is `(path, body) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })`.

### Register (Client or Professional)

```ts
const res = await post("/api/auth/sign-up/email", {
  name,
  email,
  password,
  accountType: "CLIENT", // or "PROFESSIONAL" (the only two choices)
  glowId: "studio_arc",
});
```

- 200: the cookie is set and the new address is unverified. Read
  `GET /api/v1/users/me`. If verification is required for the account, go to
  `/verify-email`. Otherwise continue to `/onboarding`. Send `accountType` to
  select the public role.
- 4xx: field problems are named in `message`; a weak password gets `WEAK_PASSWORD`
  with the reason; a duplicate email is a 4xx (see the enumeration note in
  authentication.md).
- Offer a clear choice between the two account types; there is no way to change it
  afterwards.

### Check a GlowID

Call `GET /api/v1/glow-id/availability?handle=studio.arc` after a short typing
pause. The public route returns `{ data: { glowId, available, suggestions } }`.
New handles use 3–30 letters, digits, periods, underscores or hyphens and start
with a letter or digit. The API normalizes them to lowercase.
An omitted, empty, invalid or reserved handle returns 422. The endpoint allows
30 checks per minute per client, and the response is advisory. Registration returns
`409 GLOW_ID_TAKEN` if another account claims it before signup finishes. An
invalid requested handle returns `400 INVALID_GLOW_ID`. A signup request that
omits `glowId` still receives a generated ID for legacy clients.

### Sign in / sign out

```ts
await post("/api/auth/sign-in/email", { email, password }); // 200 sets the cookie
await post("/api/auth/sign-out", {}); // clears it
```

A disabled account gets 403. Failures are generic ("email or password is
incorrect"); do not distinguish. After many failures expect 429.

### Who am I? Role-based routing

```ts
const res = await fetch("/api/v1/users/me");
if (res.status === 401) → signed out
const { data } = await res.json();
```

`data` = `{ name, email, emailVerified, emailVerificationRequired, role, status, createdAt, glowId, shareUrl, onboarding: { accountTypeRequired } }`.

Route on it, in this order:

1. 401 → sign-in.
2. `onboarding.accountTypeRequired` → account type picker (social sign-ins only) →
   `POST /api/v1/users/me/onboarding { accountType }`.
3. `emailVerificationRequired && !emailVerified` → `/verify-email`. Verification-gated writes return 403 until the account verifies.
4. `role`: `CLIENT` → client area, `PROFESSIONAL` → professional area, `ADMIN` →
   use the verified administrator API contracts below for authorized tooling.

`GET /api/auth/get-session` also works, but its JSON contains session tokens: do not
store or log them. Prefer `/api/v1/users/me`.

### Verify email, resend

The user clicks the link in the email → lands on `/email-verified` signed in.
Resend: `POST /api/auth/send-verification-email { email }` (identical response for
unknown addresses; 5 per hour per client). Pass
`callbackURL: "<your origin>/email-verified"` if you want a specific landing page; an
off-site URL is rejected (403).

### Forgot / reset / change password

```ts
await post("/api/auth/request-password-reset", { email }); // always the same response
// user clicks the emailed link → your /reset-password?token=…
await post("/api/auth/reset-password", { token, newPassword }); // all sessions are revoked
await post("/api/auth/change-password", { currentPassword, newPassword }); // signs out other devices
```

Show the password rules (10 to 128 characters; not a common password; not containing
the email's local part). After a reset, send the user to sign-in: their sessions are
gone.

If reset returns `400 PASSWORD_UNCHANGED`, ask the user to choose a different
password and let them retry on the same page with the same token.

### Sessions

`GET /api/auth/list-sessions` → devices. `POST /api/auth/revoke-session { token }`,
`POST /api/auth/revoke-other-sessions {}`, `POST /api/auth/revoke-sessions {}`
(all devices, including this one). The `token` values here are the only place you
should ever handle one, and only to pass back to `revoke-session`.

### Google (when configured)

```ts
const res = await post("/api/auth/sign-in/social", {
  provider: "google",
  callbackURL: "/dashboard", // same-origin path or your origin
  errorCallbackURL: "/sign-in?error=google",
});
const { url } = await res.json(); // redirect the browser to it
window.location.assign(url);
```

After Google returns, the user lands on `callbackURL` signed in. Then call
`/api/v1/users/me`; a **new** Google user has `onboarding.accountTypeRequired: true`
and must pick Client or Professional before anything else works. An email that
already has a StyleUp account is **not** linked automatically: the callback comes
back with an error (`account_not_linked`); tell the user to sign in with their
password and link Google from settings (`POST /api/auth/link-social`).

If Google is not configured the endpoint returns 4xx: hide the button when sign-in
with Google is unavailable. Drive this from a frontend `NEXT_PUBLIC_*` flag.

### GlowID and sharing

- `GET /api/v1/glow-id/me` → `{ data: { glowId, shareUrl } }` (Client and
  Professional). Safe to encode `shareUrl` in a QR code; it never changes.
- `GET /api/v1/glow-id/{glowId}` (public, no sign-in, case-insensitive) → the public
  profile, `type: "CLIENT" | "PROFESSIONAL"`, or `404`.
- `GET /api/v1/professionals/{glowIdOrSlug}` (public) → a published professional.

Public payloads are allowlists: they never contain email, internal ids or history.

### Client profile

`GET /api/v1/clients/me` → `{ glowId, displayName, bio, city, isPublic, shareUrl,
avatar, worlds, history: { available, items } }`.
`PATCH` any of `displayName` (≤80), `bio` (≤500, nullable), `city` (≤80, nullable),
`isPublic`, `avatarMediaId` and `worlds`. Private by default.

Client onboarding uses the last two. For the photo, upload with purpose
`profile_photo` (Clients only, always private; see image uploads below), then
`PATCH { avatarMediaId }` with the verified asset's id; `null` clears it. Another
user's asset, an unverified one or any other purpose is a 422. Replacing or
clearing the photo deletes the previous one; the maintenance cleanup removes the
file and frees its quota. `avatar` comes back as `{ mediaId, accessUrl }`, or
`null` once the photo has been deleted: fetch `accessUrl` as the owner for a
60-second signed URL. `worlds` is a set of World slugs (`["hair", "skin"]`) that replaces
the saved set; it records interest and never changes what can be booked. A verified client sees up to five of their own
completed appointments here and can page through `GET /api/v1/clients/me/history`.
Public GlowID omits appointment history.

### Professional profile and publishing

`GET /api/v1/professionals/me` → profile plus
`onboarding: { canPublish, steps: [{ key, done, requiredForPublish }] }`.
`PATCH` any of `displayName`, `bio` (≤1000), `businessName`, `websiteUrl` (https
only), `timezone` (IANA name), `isPublic`, `avatarMediaId`.

The professional photo is one of the caller's own verified public portfolio
images: upload it with `purpose: "portfolio"` and `visibility: "public"`, then
PATCH `avatarMediaId` (or `null` to remove it). A replaced photo is deleted
unless a Look or an appointment uses it. The owner profile returns
`avatar: { mediaId, accessUrl } | null` and `slugUrl`; the public profile
returns `avatar: { accessUrl } | null`, the image discovery already shows.

Publishing (`isPublic: true`) needs a display name, a non-empty bio and a verified
email; otherwise `422 PROFILE_INCOMPLETE` with `details` naming what is missing. The
checklist also reports `world_joined`, `service_added`, `location_added`,
`working_hours_set` and `published`. Render the checklist from `steps`.

`GET /api/v1/professionals/me/onboarding` returns
`{ canPublish, steps, booking: { ready, requirements: [{ key, done }] } }`.
Publishing can precede booking readiness. Readiness requires a verified email,
active account, published profile, active service in an eligible membership and
an active location with applicable weekly hours. Pass optional `worldId`,
`serviceId` and `locationId` UUIDs to scope `booking`. The checklist stays
profile-wide. Readiness measures configuration. Dated exceptions and existing
bookings affect future slot calculation.

`GET /api/v1/professionals/me/preview` returns the caller's own public profile
as clients would see it, even while hidden, plus `preview: { isPublic }`.
Booking stays closed in the preview until the page is published. Nobody else
can read a hidden profile: the public profile, portfolio and discovery routes
still return 404 or omit it.

Professional membership and location reads require a Professional session.
Writes also require verified email.

- `GET /api/v1/professionals/me/worlds` lists the caller's memberships.
  `POST` with `{ world: "hair" }` joins by slug and returns 201 on creation
  or 200 on repeat. The World must have booking or content enabled.
  Use the membership's World `id` with `DELETE /api/v1/professionals/me/worlds/{worldId}`.
  This returns 204, 404 for a missing membership or 409 when referenced by a service or Look.
- `GET /api/v1/professionals/me/locations` includes active and inactive locations.
  `POST` requires `label`, `city` and `countryCode`. The first active
  location becomes primary. Coordinate updates require both latitude and longitude,
  including when clearing them with two nulls.
- `GET/PATCH/DELETE /api/v1/professionals/me/locations/{locationId}` is scoped
  to the caller. Set `isPrimary: true` to switch primary or `isActive: true`
  to reactivate. `DELETE` returns the inactive location and retains booking
  and schedule history. If needed, another active location becomes primary.
- Public Professional and GlowID responses include `worlds`, `locations`,
  `services` and `booking: { ready, nextAvailableAt }`. Public location addresses default to city-level
  visibility. The owner can expose street, postal code and coordinates via
  `isAddressPublic`. Private profiles and inactive locations stay hidden.

## Services

- `GET /api/v1/professionals/me/services` lists active and inactive services.
  `POST` creates an active service with `world` (slug), `name`, optional
  `description`, `priceMinor`, `currency` and `durationMinutes`. The World
  must allow booking and the caller must have joined it.
- `GET/PATCH/DELETE /api/v1/professionals/me/services/{serviceId}` acts on an
  owned service. PATCH accepts the descriptive, price and duration fields
  plus `isActive`. The World is immutable. DELETE returns the deactivated
  service and retains booking snapshots and Look links. An active result
  requires a booking-enabled World.
- Use integer `priceMinor` (0–100,000,000) with a supported ISO 4217
  `currency`. For example, GBP 25.00 is `{ priceMinor: 2500, currency: "GBP" }`.
  Apply the currency's minor unit when formatting. `durationMinutes` is an
  integer from 5 to 720. Services are professional-wide within their World.
- Public `GET /api/v1/professionals/{identifier}/services` and
  `GET /api/v1/professionals/{identifier}/services/{serviceId}` use the
  professional's slug or GlowID. Results include `world: { slug, name }`
  and `professional: { glowId, slug, displayName }`. Public profiles embed
  the first 20 eligible services, ordered by service ID. The dedicated list
  supports `limit` (1–50, default 20) and `cursor`, as does the owner list.
  The public response exposes active services in booking-enabled Worlds for
  published, active profiles. No slot calculation is included.

## Weekly working hours

`GET /api/v1/professionals/me/working-hours` returns `{ timezone, intervals }`.
Each interval is `{ locationId, dayOfWeek, startTime, endTime }`. ISO weekdays
run from Monday (1) to Sunday (7). Use `null` for professional-wide hours.
Location-specific intervals add hours only at their owned location.

`PUT` replaces the entire schedule with `{ intervals }` (up to 256).
Omitted days are closed unless a professional-wide rule applies. Remove
inactive locations from the replacement. Times use local `HH:mm[:ss]` in
the profile's IANA timezone. For an overnight shift use two rows, e.g.
Monday `22:00–24:00` and Tuesday `00:00–02:00`. Adjacent intervals work.
Overlapping intervals in the same or intersecting scopes return 409 and the
previous schedule stays intact. Concurrent valid replacements are serialized.
Existing bookings keep their times and status.

## Availability exceptions

- `GET /api/v1/professionals/me/availability-exceptions` returns an owner-only
  page ordered by `date,id`. Filter with inclusive local `from` and `to` dates
  and optional owned `locationId` (includes professional-wide rules). Page with
  `limit` (1–50, default 20) and `cursor`.
- `POST` takes local `date`, `type` (`unavailable` or `available`), optional
  `locationId` (null or omitted means professional-wide) and private
  `reason`. Include `startAt` and `endAt` together as ISO 8601 timestamps
  with an explicit offset and whole-second precision. For example, on a
  London summer date, `2030-07-01T09:00:00+01:00` stores `09:00:00`.
  Both timestamps must form an increasing interval on the local date.
  Ending exactly at the following local midnight is allowed.
- Use `unavailable` without times for a holiday or full day off. Supply times
  for breaks and blocked periods. Use timed `available` rules to add hours.
  Responses return the stored local `date`, `startTime`, `endTime` and
  `timezone`. Changing the profile timezone reinterprets these wall-clock
  rules. Repeated clock times during a DST fold share the same rule.
- `PATCH /api/v1/professionals/me/availability-exceptions/{exceptionId}`
  edits the selected rule. Provide new paired timestamps when moving a timed
  rule to a new date, or two nulls for a full-day closure. `DELETE` removes
  the rule and returns 204. Neither action modifies existing bookings.
- Overlapping opposite types on the same date and scope are rejected. Across
  scopes, an applicable `unavailable` rule wins over `available`. With neither
  exception, weekly hours apply. Interval ends are exclusive. Writes require a
  verified Professional and active owned locations for location-specific rules.

## Beauty Worlds and waitlists

`GET /api/v1/worlds` (public) returns the six worlds:
`{ slug, name, description, sortOrder, capabilities: { booking, content, waitlist } }`.
**Drive the UI from `capabilities`, never from a hardcoded list**: today only Hair has
`booking: true`; the other five have `waitlist: true`. `GET /api/v1/worlds/{slug}` returns one.

Waitlist (Client or Professional, verified email, identity complete):

- `POST /api/v1/worlds/{slug}/waitlist`, no body. The side is taken from the account role;
  do not send it. `201` first join, `200` if already joined (treat both as success, the
  response is the entry). `409 CONFLICT` if `capabilities.waitlist` is false (Hair): hide
  the button instead of relying on the error. `403 EMAIL_NOT_VERIFIED` → verification banner.
- `DELETE /api/v1/worlds/{slug}/waitlist` → `{ withdrawn }` (idempotent; allowed even if the
  world stopped accepting sign-ups).
- `GET /api/v1/waitlist/me` → the caller's entries
  `{ world: { slug, name }, participantType, joinedAt }`; use it to show "You're on the list".
  Readable before email verification.

Admins get 403 on all three.

Landing-page visitors can join with `POST /api/v1/worlds/{slug}/waitlist/email`
and a JSON body `{ email }`. This is a first-party public write with its own
rate limit. Both new and duplicate entries return `{ data: { joined: true } }`.
Read World capabilities before showing the form. Verified administrators can
read email entries with `GET /api/v1/admin/waitlist`, using the standard
`limit` and `cursor` query parameters. Each entry contains the email, World,
and signup time.

## Contact page

`POST /api/v1/contact` takes a message from the frontend's `/contact` page, from
anyone, signed in or not: `{ topic, role?, message, name?, email?, website? }`.
`topic` is `idea`, `problem`, `question`, `partnership` or `praise`; `role` is
`client`, `professional` or `curious`; `message` is 10 to 2000 characters. `website` is a hidden field that people never see:
a filled value is dropped silently with the same `{ data: { sent: true } }`.
The message is saved for the verified administrator inbox. When email delivery
is configured, it is also forwarded to `CONTACT_INBOX_EMAIL`, with the supplied
email as Reply-To. Forwarding failures leave the saved message available in the
inbox. Limits: 5 per network per 10 minutes and 120 per hour for the whole inbox.

`GET /api/v1/admin/contact` returns paginated private contact messages with
`id`, `topic`, `role`, `message`, `name`, `email` and `createdAt`. Sender fields
are nullable. Reads are audited without contact text or addresses in the audit
record.

## In-app notifications

Verified administrators use `POST /api/v1/admin/notifications` with
`{ idempotencyKey, title, message }`. The UUID key is reused for retries of the
same message. The title is 3–100 characters and the message is 10–2,000 characters.
The result contains `id` and `recipientCount`. Sending snapshots the active,
email-verified client and professional audience and audits the send in the same
transaction. `GET /api/v1/admin/notifications` returns paginated send history.

`GET /api/v1/notifications` returns `{ id, title, message, createdAt }` entries
for the signed-in, verified member's assigned notifications, newest first.
List requests accept `limit` and `cursor`. The UI renders both fields as plain text.

## Image uploads (Phase 04A)

1. Send `POST /api/v1/media/uploads` with `{ contentType, sizeBytes, purpose,
visibility? }`. Use `portfolio` as a verified Professional, or
   `appointment_reference` or `profile_photo` as a verified Client (both
   always private). Visibility defaults to
   private. Only a Professional can request a public portfolio image.
2. Send the original file as the direct PUT body to `data.upload.url` with
   `data.upload.headers`. Use `credentials: "omit"`. The browser derives
   `Content-Length` from the file. The signed request expires in five minutes
   by default and uses an if-absent condition. If a retry gets 412 after a
   successful upload, attempt completion.
3. Send `POST /api/v1/media/{mediaId}/complete` with an empty body. The
   response is the asset. `verified` includes the actual encoded size and
   dimensions. `rejected` includes a safe rejection reason. A 409 before the
   file arrives can be retried. The completion window ends 14 minutes after
   the signed PUT expires.
4. `GET /api/v1/media/{mediaId}` returns `{ asset, download }`. Verified
   visible assets receive a 60-second signed GET. The owner can also read
   pending, rejected and deleted metadata with `download: null`. Guests get
   a 404 for private, unverifiable or unpublished assets.
5. `DELETE /api/v1/media/{mediaId}` hides the asset immediately and returns
   its deleted lifecycle state. Underlying private objects are removed safely,
   with retry and staging cleanup as needed. Retry a 503 from DELETE if the
   storage provider is temporarily unavailable. A booking reference blocks
   deletion with 409.

Use JPEG, PNG or WebP with a maximum 5,000,000 byte input by default. A quota
conflict returns 409, a daily or burst limit returns 429, and unavailable R2
or an exhausted global budget returns 503. Treat every signed URL as sensitive.
Set the frontend's R2 allowlisted upload and image origins when deployed.
The bucket must allow PUT from the exact frontend origin with
`Content-Type` and `If-None-Match`. Allow GET from the same origin if the
frontend fetches image bytes directly. Keep bucket public access disabled.

## Looks, portfolios and GlowFeed

- A verified Professional creates a draft with `POST /api/v1/looks`. Send
  `title` (the caption), `world` (slug), optional `description`, `visibility`
  (`public` by default or `unlisted`), and optional `mediaIds` and
  `serviceIds`. The arrays accept up to ten unique UUIDs each. Image order
  determines cover position. Images must be the caller's verified public
  portfolio uploads. Services must be active and owned by the caller in the
  Look's booking-enabled World. Service links are optional.
- `coverCrop` (`{ x, y, zoom }` or null) frames the first image in GlowFeed's
  8:5 thumbnail. The stored image is never cut. Send it together with
  `mediaIds`: new images without it clear the framing.
- `GET /api/v1/professionals/me/looks` lists all lifecycle states in ID order.
  Use the owner UUID for detail, edits and archive. `PATCH /api/v1/looks/{lookId}`
  sets `status: "published"` to publish or `status: "draft"` to unpublish.
  Publish requires at least one eligible image and content-enabled World
  membership. Provided arrays replace their associations, and an empty array
  clears them. World is fixed after creation. `DELETE` archives the Look,
  preserving the row, links and existing booking references.
- Public `GET /api/v1/looks/{lookId}` uses the case-sensitive `publicId`.
  `shareUrl` currently resolves directly to this same-origin API. Public and
  unlisted Looks can be shared when published and visible. Unlisted Looks are
  excluded from feed and portfolio results. All public reads require a
  published profile, active Professional, enabled content World and an
  eligible image. Images that lose eligibility disappear from content reads.
- `GET /api/v1/feed` and `GET /api/v1/looks` return the same public listing
  with optional `world` and `professional` (slug or GlowID) filters.
  `GET /api/v1/professionals/{identifier}/portfolio` lists that Professional's
  public Looks. Public profiles include a three-item `portfolio.items`
  preview with `url` and `nextCursor`. Public listings are ordered by
  publication time and ID, newest first. Keep filters fixed when paging.
  Lists accept `limit` (1–50, default 20) and opaque `cursor`.
- Fetch `images[].accessUrl` through the same-origin media API. It rechecks
  access and returns a short-lived signed URL. Feed and portfolio reads issue
  no signed URLs themselves. Service cards include `id`, `priceMinor`,
  `currency`, and `durationMinutes`. Inactive services are omitted. The
  Look and each returned service expose `booking: { eligible, nextAvailableAt }`.
  Eligibility uses the current profile, verification, World capabilities,
  service status and an active location with applicable weekly hours.
  A service card’s `booking.entryUrl` opens its public embedded booking entry.
  `nextAvailableAt` is a UTC timestamp or null. The Look's
  `booking.upcomingSlots` adds up to two distinct start times in chronological
  order, each with the linked service ID, location ID and appointment time zone.
  Open the Look's booking steps to verify a slot before sending a request.
  See the preview limits below.

## Local development checklist

1. Backend `.env.local`: `BETTER_AUTH_URL` = the **frontend** origin you open in the
   browser (`http://localhost:3010`).
2. Frontend env: `BACKEND_INTERNAL_URL=http://localhost:3001`. It is read when the
   frontend server handles a request. Configure it for each deployment.
3. Open only the frontend origin. Opening `localhost:3001` directly gets you a
   different cookie origin and CSRF failures.
4. Without Resend configured, emails are not delivered (development logs a warning
   and nothing else). To test verification/reset flows locally, read the link from
   the test mailbox in automated tests, or configure Resend.
5. Production cookies are `Secure`: both apps need HTTPS there.

## Appointments and booking entries (Phase 05)

- Guests can call `GET /api/v1/professionals/{identifier}/services/{serviceId}/booking`
  or `GET /api/v1/looks/{lookId}/booking/{serviceId}`. These relative links
  resolve current prices, eligible locations, an advisory `nextAvailableAt` and
  the originating `lookPublicId` for embedded booking. A service's
  `booking.entryUrl` is null if it is ineligible.
- Use `GET /api/v1/professionals/{identifier}/availability` or
  `GET /api/v1/professionals/{identifier}/services/{serviceId}/availability`
  for slots. Both accept `from` (inclusive), `to` (exclusive), `locationId` and
  `limit` (1–50, default 20). The professional route also accepts `serviceId`.
  Each slot contains `serviceId`, `locationId`, `startsAt`, and `endsAt`.
  Use explicit offsets, keep the range within the configured horizon, and use
  the returned UTC instant when selecting time during a clock change.
- Profiles, public services, Looks, portfolios and GlowFeed show advisory
  availability. Profile summaries cover the first 20 listed services and broad
  previews calculate at most 40 services across 12 professionals per batch.
  Null can mean there is no slot or the service is outside the preview cap.
- A verified Client posts `{ serviceId, locationId, startsAt, lookPublicId?,
referenceLookPublicId?, referenceMediaIds?, clientNote? }` to
  `/api/v1/bookings` with `Idempotency-Key` (8–128 letters, digits, underscores
  or hyphens). Retry the same request with the same key. The first response is
  201 and retries return 200 with the current appointment. A different request
  with the same key, a stale slot or an invalid state transition returns 409.
  Prices, duration, end time and client identity come from the server.
- Use `GET /api/v1/bookings` with `view=upcoming|past|all`, `status`, `from`,
  `to`, `limit` and `cursor`. Date filters apply to the start time. Upcoming
  returns current holds and confirmed appointments in earliest-first order.
  Past returns appointments whose end has elapsed. Use `all` with a status
  filter to find cancelled future appointments. Past, all, and completed client
  history sort newest first. Keep filters fixed between pages.
- Each appointment includes `professional: { glowId, slug, displayName }`,
  the booked professional's public identity, so a client can see who the
  appointment is with and rebook the same service.
- Each appointment also includes `client: { glowId, displayName }`, the
  booking client's public identity, so the professional sees who is coming.
  Email addresses and client photos are never included.
- A professional declines a pending request with `cancel` (optional
  `{ reason }`). Send `expectedStatus: "pending"` (or `"confirmed"` when
  cancelling an appointment) so a screen that is out of date gets a 409
  instead of cancelling a booking that changed in the meantime. Expired requests are cancelled with the reason
  `reservation_expired`; show them as expired rather than printing the reason.
- `GET /api/v1/bookings/{bookingId}` returns participant-only details and
  status history. Read images through `references[].accessUrl` to receive the
  same short-lived media download envelope used elsewhere. A selected Look
  preserves its cover and title. Clients can attach their own verified private
  uploads. The combined limit is five references, including the originating Look.

| Action (POST under `/api/v1/bookings/{bookingId}/`) | Who                    | Allowed transition                                                   |
| --------------------------------------------------- | ---------------------- | -------------------------------------------------------------------- |
| `confirm`                                           | Professional           | Pending → confirmed before the hold deadline, an hour before start   |
| `cancel`                                            | Client or Professional | Pending or confirmed → cancelled before start. Optional `{ reason }` |
| `complete`                                          | Professional           | Confirmed → completed at or after the end                            |
| `no-show`                                           | Professional           | Confirmed → `no_show` at or after the end                            |

Pending holds default to 24 hours and always expire at least one hour before
the appointment starts. Times are offered only while the professional still has
`BOOKING_MIN_NOTICE_MINUTES` to answer before that deadline, so with the
default of 30 the earliest start is 90 minutes away. Elapsed holds stop blocking slots immediately. The cleanup job or
the next applicable booking operation records the cancellation.

## Professional discovery (Phase 06)

`GET /api/v1/discovery/professionals` is public and uses `{ data, meta }`.
Keep filters and sort fixed when passing `meta.nextCursor`. The page limit is
1–50 and defaults to 20.

| Query                                         | Behavior                                                                                                                                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `q`                                           | Literal case-insensitive substring, at least three characters. An exact GlowID (with or without `@`) ranks first, then GlowID and display-name matches, then business names, then active service names. |
| `world`, `service`, `serviceId`               | World slug, active service-name substring (at least three characters), and exact service UUID. A World without a service filter can also surface content-only professionals.                            |
| `city`, `region`, `postalCode`, `countryCode` | Case-insensitive exact matches on the same active location. Postal-code filtering requires an opted-in public address. Country codes are ISO alpha-2.                                                   |
| `latitude`, `longitude`, `radiusKm`           | Paired decimal coordinates. Radius defaults to 25 km and accepts 1–100 km. Nearby search uses opted-in locations and returns the nearest matching distance.                                             |
| `minPriceMinor`, `maxPriceMinor`, `currency`  | Inclusive minor units. Supply the currency when filtering or sorting on price.                                                                                                                          |
| `bookingReady`                                | `true` or `false` based on the current account, matching offers and applicable weekly hours at matching locations.                                                                                      |
| `sort`                                        | `relevance`, `distance`, `price` or `-price`. Defaults to distance with coordinates, relevance otherwise. Price uses the minimum matching price in the chosen currency. GlowID breaks ties.             |

Results include display name, business name, GlowID and share links, an optional
verified public `profileImage.accessUrl`, eligible Worlds, matching locations
and up to three relevant services. `portfolio.latest` contains a Look and its
cover when available. Use the returned media API paths to obtain signed downloads.
Distance is rounded to the nearest metre. Street-level data is present only on
public addresses. Availability is advisory and follows the shared cap of 40
services across 12 professionals. A null preview can mean there is no slot or
the service is outside that cap.

An unknown `world` slug returns `422 VALIDATION_ERROR` with a detail for `world`.
A known World with no matching professionals returns an empty page.

## Administrator accounts (Phase 06)

- `GET /api/v1/admin/users` accepts `q` (name or email substring, 2–120
  characters), `role`, `status`, `from`, `to`, `limit` and `cursor`. Dates filter
  registration time, inclusive at `from` and exclusive at `to`. Results are
  newest first, with the user ID breaking ties. `meta.totalCount` is the total
  number of users. `meta.filteredCount` counts all users matching the filters
  across pages.
- `GET /api/v1/admin/users/{userId}` returns registration and account details.
- `POST /api/v1/admin/users/{userId}/disable` accepts an optional JSON
  `{ reason }` up to 500 characters and returns `{ sessionsRevoked,
alreadyDisabled }`. Self-disable and other administrator targets return 409.
  Repeat calls are safe. Existing appointments and identity are preserved.
- `POST /api/v1/admin/users/{userId}/reactivate` accepts an empty body or `{}`.
  It restores sign-in and clears the disabled timestamp for a disabled client
  or professional. It returns `{ changed: true }` for a reactivation or
  `{ changed: false }` if the account is already active. Reactivated users sign
  in again. Administrator targets return 409 and deleted accounts return 404.

All routes require an active, verified administrator session. Guests receive
401 and other roles receive 403. Account changes require the normal same-origin
CSRF check. The optional disable reason is validated. Audit records whether it
was supplied alongside the actor, target and revoked session count.
