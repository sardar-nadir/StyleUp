# API conventions

All product endpoints live under `/api/v1`. Authentication is served separately
by Better Auth at `/api/auth/*` (its own request and response format). Operational
endpoints (`/api/health`) are unversioned. A breaking change ships as `/api/v2`
alongside `v1`; additive changes (new fields, new endpoints) stay in `v1`.

The browser reaches these paths through the frontend's same-origin proxy; see
[architecture.md](architecture.md).

Mounted routes include version, identity, Beauty Worlds, waitlists, Professional
onboarding, media, discovery, bookings and administrator accounts. See
[OpenAPI](openapi.yaml) and the [endpoint inventory](handover.md#endpoint-inventory).

## Route handlers

Every route is `createRouteHandler(...)`: request id, CSRF origin check for
non-safe methods, optional rate limiter, error mapping, `Cache-Control: no-store`.
Protected handlers authenticate with `requirePermission`, parse with a strict Zod
schema, call one service and return a DTO. Never return database rows.

## Envelopes

```jsonc
// success
{ "data": { } }
// success, collection
{ "data": [ ], "meta": { "limit": 20, "nextCursor": "eyJ…" } }
// failure
{ "error": { "code": "VALIDATION_ERROR", "message": "Validation failed",
             "requestId": "…", "details": [{ "path": "name", "message": "…" }] } }
```

`nextCursor` is `null` on the last page. `details` appears only for validation
errors. Messages never contain internals, SQL or stack traces; the request id
links a response to the server log.

Unmatched `/api/v1/*` routes return a JSON `404 NOT_FOUND` response in this
envelope. On the frontend origin, unmatched API paths outside the versioned
and Better Auth routes use the same JSON 404.

## Status codes

| Status | Meaning                                                                    |
| ------ | -------------------------------------------------------------------------- |
| 200    | OK                                                                         |
| 201    | Created                                                                    |
| 204    | Mutation succeeded without a response body                                 |
| 400    | Malformed request, invalid cursor                                          |
| 401    | Not signed in (or account disabled)                                        |
| 403    | Wrong role, cross-origin write, unverified email, onboarding not done      |
| 404    | Missing, or not owned by the caller (do not reveal which)                  |
| 409    | Conflict: slot already booked, duplicate waitlist entry, already onboarded |
| 413    | Body too large (limit 100 KB)                                              |
| 415    | Wrong content type                                                         |
| 422    | Input failed validation, or profile incomplete for publishing              |
| 429    | Rate limited (`Retry-After` set)                                           |
| 500    | Unexpected; no detail                                                      |

## Error codes

`error.code` is stable; branch on it, not on the message.

| Code                     | Status | When                                                                |
| ------------------------ | ------ | ------------------------------------------------------------------- |
| `BAD_REQUEST`            | 400    | Malformed request, invalid cursor                                   |
| `UNAUTHORIZED`           | 401    | No valid session                                                    |
| `FORBIDDEN`              | 403    | Role or permission missing, cross-origin write                      |
| `EMAIL_NOT_VERIFIED`     | 403    | A write that needs a confirmed email                                |
| `ONBOARDING_REQUIRED`    | 403    | Social sign-in has not chosen Client or Professional yet            |
| `NOT_FOUND`              | 404    | Missing, not owned, private, unpublished or disabled (not revealed) |
| `CONFLICT`               | 409    | Database uniqueness or exclusion conflict                           |
| `ALREADY_ONBOARDED`      | 409    | Onboarding repeated, or the account chose its type at registration  |
| `PAYLOAD_TOO_LARGE`      | 413    | Body over the limit                                                 |
| `UNSUPPORTED_MEDIA_TYPE` | 415    | Not `application/json`                                              |
| `VALIDATION_ERROR`       | 422    | Strict schema failed; `details` lists `{ path, message }`           |
| `PROFILE_INCOMPLETE`     | 422    | Publish refused; `details[].path` is the missing onboarding step    |
| `RATE_LIMITED`           | 429    | Limit hit; `Retry-After` header in seconds                          |
| `INTERNAL_ERROR`         | 500    | Unexpected; nothing else is revealed                                |

`/api/auth/*` keeps Better Auth's own `{ code, message }` format (see
[authentication.md](authentication.md)); only `Retry-After`, `x-request-id` and
`Cache-Control: no-store` are added.

Database errors map through `classifyDbError`: `unique_violation` and
`exclusion_violation` become `409`; `check_violation` and `foreign_key_violation`
caused by user input become `422`; anything else is a `500`.

## Pagination

Collections use **keyset (cursor) pagination**, never offsets: stable under
inserts and cheap on the partial indexes.

- `?limit=` default 20, maximum 50.
- `?cursor=` is opaque (base64url JSON of the last row's sort keys). Clients must
  not build or inspect it. A malformed cursor is `400`.
- Helpers: `paginationQuerySchema`, `encodeCursor`, `decodeCursor`, `buildPage`
  in `src/server/http/pagination.ts`; respond with `okPage(items, meta)`.
- Fetch `limit + 1` rows; `buildPage` trims the extra one and sets `nextCursor`.
- Every sort needs a unique tiebreaker (`id`) so the cursor is total.

## Sorting and filtering

`?sort=name,-createdAt` (leading `-` descends), at most three fields, each from a
per-endpoint **allow-list** (`parseSort`); anything else is `422`. Filters are
explicit named query parameters validated by a strict schema, never free-form
column names or operators.

## Request rules

- Bodies use `z.strictObject`: unknown fields are rejected.
- `role`, `ownerId`, `userId`, `professionalId` of the caller and similar are
  derived from the session, never accepted from the client.
- Mutations that must not run twice (booking creation) should accept an
  `Idempotency-Key` header stored in `bookings.idempotency_key`. The same key
  and normalized request return the existing appointment. Changing the request
  while reusing the key returns 409.
- Timestamps are ISO 8601 UTC strings. Money is `{ priceMinor, currency }`.
- Identifiers in URLs are UUIDs, except Looks, which have a short `publicId`.

## OpenAPI

[openapi.yaml](openapi.yaml) is hand-maintained. Plan:
derive JSON Schema from the same Zod schemas the routes use (`z.toJSONSchema()`), so
the documentation cannot drift from validation.
