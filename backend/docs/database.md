# Database

PostgreSQL (Neon in development), accessed through Drizzle ORM with
`casing: "snake_case"`: schema keys are camelCase, columns are snake_case. The
schema is in `src/infrastructure/db/schema/`, one file per area. See
[erd.md](erd.md) for the diagram (generated; `npm run docs:erd`).

> **Status:** both migrations were applied to an empty throwaway PostgreSQL 18.7
> (the real `db:migrate` CLI, twice, plus the migrator used by the tests), and
> all 75 Phase 01 tests passed on it at the time, including a 10-way concurrent booking
> race. As a negative control, the same race let all 10 inserts succeed once
> `bookings_no_overlap` was dropped. The migrations and the world seed were then
> applied to the Neon database (also PostgreSQL 18.7); a read-only check found
> all 23 tables, 56 checks and unique constraints, 30 indexes, 34 foreign keys,
> both exclusion constraints, 4 triggers and both extensions. The `tests/db`
> suite was **not** run against Neon (it drops schemas) and only PostgreSQL 18.7
> was tested.
>
> **Phase 02 made no schema change.** No new migration exists; the Neon database is
> untouched since initialisation. The Phase 01 integrity, booking and seed tests (68; the Phase 01 `auth-adapter` file was replaced by the broader Phase 02 auth suites) still pass beside
> the Phase 02 suites in `tests/db/`. One new database artefact, applied to Neon
> on 2026-12-14 with explicit approval (roles only; no tables, rows or schema
> changed, verified by identical before/after snapshots): `scripts/sql/runtime-role.sql`,
> the least-privilege runtime role (see [authentication.md](authentication.md#least-privilege-database-role)).
> Phase 02 also uses `rate_limits` for application rate limits (keys prefixed
> `app:`), `verifications` for email and reset tokens, and `audit_logs` as written
> by `modules/audit`.

Phase 04A migration `0002_media_reservations.sql` is applied to Neon. It preserves
existing media rows, adds reservation and cleanup fields on `media_assets`,
and creates `media_usage_counters` for durable monthly accounting. All
previous migrations remain intact. Phase 04B uses the existing Look tables.

## Tables (24 after Phase 04A)

| Area              | Tables                                                                         |
| ----------------- | ------------------------------------------------------------------------------ |
| Identity and auth | `users`, `sessions`, `accounts`, `verifications`, `rate_limits` (Better Auth)  |
| Identity (ours)   | `glow_ids`, `client_profiles`, `professional_profiles`                         |
| Worlds            | `beauty_worlds`, `professional_worlds`, `client_worlds`, `world_waitlist`      |
| Offering          | `professional_locations`, `services`                                           |
| Media and Looks   | `media_assets`, `media_usage_counters`, `looks`, `look_media`, `look_services` |
| Availability      | `working_hours`, `availability_exceptions`                                     |
| Bookings          | `bookings`, `booking_references`, `booking_status_history`                     |
| Audit             | `audit_logs`                                                                   |

## Conventions

- Primary keys are `uuid` with `gen_random_uuid()`. Better Auth is configured
  (`advanced.database.generateId: "uuid"`) to produce UUIDs too.
- Every timestamp is `timestamptz`. Times of day (`working_hours`) are `time` and
  are interpreted in the professional's `timezone`.
- Money is an integer in minor units (`price_minor`) plus an ISO 4217
  `currency`. Never a float.
- Enumerations are PostgreSQL enums (`user_role`, `booking_status`, ...), so the
  database rejects unknown values.
- Rows that carry history or identity (bookings, audit, GlowID, profiles, media) are never cascade-deleted.
  Their foreign keys are `RESTRICT`; PostgreSQL reports a violated `RESTRICT` as
  SQLSTATE `23001`, not `23503`. `classifyDbError` maps both.
- Booking snapshots (`service_name`, `service_duration_minutes`, `price_minor`,
  `currency`) are copied at booking time, so later edits to a service do not
  rewrite history.

## Integrity rules

Generated migration `0000_initial_schema.sql` holds tables, keys, checks and
ordinary indexes. Hand-written `0001_integrity_constraints.sql` holds what
Drizzle's DSL cannot express.

### Check constraints (selection)

| Rule                                               | Constraint                                                |
| -------------------------------------------------- | --------------------------------------------------------- |
| New GlowID format `^[a-z0-9][a-z0-9._-]{2,29}$`    | `glow_ids_format`                                         |
| Price 0..100,000,000 minor units                   | `services_price_valid`                                    |
| Duration 5..720 minutes                            | `services_duration_valid`                                 |
| Currency `^[A-Z]{3}$`                              | `services_currency_format`, `bookings_currency_format`    |
| Booking end after start, window equals duration    | `bookings_time_order`, `bookings_window_matches_duration` |
| Cancelled status iff `cancelled_at`                | `bookings_cancellation_consistency`                       |
| Working hours end after start, ISO weekday 1..7    | `working_hours_interval_valid`, `working_hours_day_valid` |
| Disabled user has `disabled_at`                    | `users_disabled_consistency`                              |
| Published Look has `published_at`                  | `looks_published_has_timestamp`                           |
| MVP media is JPEG/PNG/WebP, 1 B..100 MiB           | `media_assets_mvp_images_only`, `media_assets_size_valid` |
| Coordinates both set or both null                  | `professional_locations_coordinates_valid`                |
| Audit action is `noun.verb`, metadata is an object | `audit_logs_action_format`, `audit_logs_metadata_object`  |

The complete list is in the migration; names follow `<table>_<rule>`.

Migration `0007_glowid_periods.sql` enforces the new format on writes.
Existing 31- and 32-character GlowIDs and their share URLs are preserved.

### Composite foreign keys

A service, Look or booking must belong to the professional **and** world it
names, so a mismatch is impossible rather than merely checked in code:

- `services (professional_id, world_id)` → `professional_worlds`.
- `looks (professional_id, world_id)` → `professional_worlds`.
- `look_services` → `looks (id, professional_id, world_id)` and
  `services (id, professional_id, world_id)`.
- `bookings_service_fkey (service_id, professional_id, world_id)` → `services`.
- `bookings_location_fkey (location_id, professional_id)` → `professional_locations`.
- `working_hours` and `availability_exceptions (location_id, professional_id)`.

### Uniqueness

Case-insensitive email (`users_email_lower_key`), GlowID and its owner, one
profile per user, `world_waitlist_identity_key (user_id, world_id,
participant_type)`, `professional_locations_one_primary_key` (partial: one
primary location per professional), `bookings_idempotency_key (client_user_id,
idempotency_key)` (partial: only when a key is supplied).

### Double-booking: `bookings_no_overlap`

```sql
ALTER TABLE bookings ADD CONSTRAINT bookings_no_overlap EXCLUDE USING gist (
  professional_id WITH =,
  tstzrange(starts_at, ends_at, '[)') WITH &&
) WHERE (status IN ('pending', 'confirmed', 'completed'));
```

- Enforced by PostgreSQL, so it holds under concurrent transactions and across
  backend instances. The loser of a race fails with SQLSTATE `23P01`, which the
  API turns into `409`.
- `'[)'` ranges: a booking ending at 10:00 and one starting at 10:00 are
  adjacent, not overlapping.
- `cancelled` and `no_show` do not hold the calendar; reinstating one that would
  now collide fails the same way.
- Keyed on the professional, not the location, so a person cannot be in two
  places at once.
- Needs the `btree_gist` extension (supported by Neon).

The booking API must still check availability and working hours; the
constraint guarantees only that two held bookings never overlap.
Availability ignores pending rows whose expiry has passed. Booking creation
transitions intersecting stale rows before it inserts. Scheduled expiry records
cancellations and releases the exclusion constraint for other slots.

### Triggers (`0001_integrity_constraints.sql`)

| Trigger                                                 | Effect                                                           |
| ------------------------------------------------------- | ---------------------------------------------------------------- |
| `glow_ids_protect`                                      | Rejects changing `glow_id` or `user_id` and any delete (23001)   |
| `audit_logs_no_update_delete`, `audit_logs_no_truncate` | Audit log is append-only (23001)                                 |
| `look_media_owner_check`                                | Media on a Look must be owned by the Look's professional (23514) |

A superuser can disable triggers; the application role must not be one (see
[security.md](security.md)).

### Working hours

`working_hours_no_overlap` (GiST exclusion) stops overlapping ranges for the
same professional, location (null treated as "all locations") and weekday.
Adjacent ranges are allowed.

## Indexes

Every index below exists for a named query. Foreign keys are **not** indexed
automatically (PostgreSQL does not); the ones skipped on purpose are listed.

| Index                                                                      | Serves                                                   |
| -------------------------------------------------------------------------- | -------------------------------------------------------- |
| `looks_feed_idx` (partial: published, public)                              | GlowFeed keyset pagination, `published_at DESC, id DESC` |
| `looks_world_feed_idx` (partial)                                           | The same, filtered by world                              |
| `looks_portfolio_idx` (partial)                                            | A professional's published Looks                         |
| `bookings_professional_start_idx`                                          | A professional's calendar by time                        |
| `bookings_client_start_idx`                                                | A client's history                                       |
| `bookings_no_overlap` (GiST)                                               | Overlap enforcement and range queries per professional   |
| `services_professional_idx`, `services_world_idx` (partial: active)        | A professional's menu; services per world                |
| `professional_locations_geo_idx` (partial)                                 | Bounding-box search on latitude and longitude            |
| `professional_locations_city_idx` (partial)                                | City filter                                              |
| `professional_worlds_world_idx`                                            | Professionals in a world                                 |
| `world_waitlist_world_idx`                                                 | Waitlist per world                                       |
| `*_trgm_idx` on display name, business name, service name (GIN, `pg_trgm`) | Substring search                                         |
| `media_assets_owner_idx`, `media_assets_pending_idx` (partial)             | Owner's media; cleanup of unverified uploads             |
| `sessions_user_id_idx`, `sessions_expires_at_idx`                          | Revoke a user's sessions; purge expired ones             |
| `users_created_at_idx`, `users_disabled_idx` (partial)                     | Admin listing; disabled accounts                         |
| `audit_logs_created_idx`, `_actor_idx`, `_resource_idx`                    | Audit queries by time, actor and resource                |

Not indexed deliberately, because nothing queries by them yet and each index
costs every write: `bookings.service_id`, `bookings.look_id`,
`bookings.location_id`, `booking_references.look_id`/`media_id`, the avatar media
columns. Deleting those parents is blocked or rare; add an index when a real query
or delete pattern needs one.

## Location search

Discovery uses the existing partial coordinate index for a bounding-box filter
and computes great-circle distance in PostgreSQL before ranking and pagination.
Only active locations with public addresses and coordinates enter nearby search.
The bounding box wraps at the antimeridian and covers all longitudes when the
radius reaches a pole. Text search uses the existing partial trigram indexes.
Phase 06 adds no migration or runtime grants.

On disposable PostgreSQL 18 with 18,000 synthetic profiles, `EXPLAIN ANALYZE`
used all three trigram indexes for selective name and service search and the
coordinate index for nearby search. The combined text, nearby and price query
used both index families.

## Roles

`users.role` is one value: `CLIENT`, `PROFESSIONAL` or `ADMIN`. Having a
`professional_profiles` row does not change the role. **Extension path:** if one
person must hold several roles, add `user_roles (user_id, role)` with a unique
key, backfill from `users.role`, then read roles from it. Nothing else in the
schema depends on the single column.

## Account removal

`users.status` (`active` | `disabled`) with `disabled_at`, and `deleted_at` for a
future soft delete. Disabled accounts cannot start sessions
(`databaseHooks.session.create.before`) and `getSessionUser` rejects their
existing sessions. Users with a profile, GlowID, media, bookings or audit entries cannot be
hard-deleted (`RESTRICT`); disable them. Only sessions and accounts cascade. A
real erasure request needs a deliberate anonymisation procedure, not `DELETE`.

## Migrations

```bash
npm run db:generate -- --name <what_changed>   # from the Drizzle schema
npm run db:check                               # history consistency
npm run db:migrate                             # applies to the CONFIGURED database
```

- Review generated SQL before committing. Custom SQL goes in a new
  `drizzle-kit generate --custom` migration; never edit an applied migration.
- `db:migrate` uses `DATABASE_MIGRATION_URL`, then `DATABASE_URL_UNPOOLED`, then
  `DATABASE_URL`. In this repository `.env.local` points at the Neon **production**
  branch: do not run it without deciding that is the intended target. Prefer a
  Neon branch for experiments.
- Never use `drizzle-kit push` against a shared database.
- Migrations only move forward; there are no down migrations. Roll back with a
  new migration or a Neon restore.

## Seeds

| Command                                       | What it does                                                   |
| --------------------------------------------- | -------------------------------------------------------------- |
| `npm run db:seed`                             | Upserts the six Beauty Worlds (production-safe, idempotent)    |
| `ALLOW_DEV_FIXTURES=true npm run db:seed:dev` | Adds fixture users, a professional, services, a Look. Dev only |

- World seeding updates name, description and order but **never** the capability
  flags (`booking_enabled`, `content_enabled`, `waitlist_enabled`), so an
  operator's change survives a re-seed. Initial state: Hair bookable; the other
  five waitlist-only.
- Fixtures refuse to run when `NODE_ENV=production` or without
  `ALLOW_DEV_FIXTURES=true`. They use fixed UUIDs and `ON CONFLICT DO NOTHING`,
  and create **no accounts, passwords or admins**.
- Neither command is run automatically. The runner prints only the database
  host name.

## Tests

`npm run test:db` (needs `TEST_DATABASE_URL` and `TEST_DATABASE_ALLOW_RESET=true`)
resets that database and exercises: GlowID uniqueness and immutability, foreign
keys, price/duration/currency checks, waitlist uniqueness, composite keys, the
Look-media trigger, audit immutability, working-hours overlap, media policy,
every double-booking case (overlap, adjacent, per-status, cross-location,
10-way concurrent insert), Better Auth on the real adapter, and seeds. Without
the variable the tests skip; a skip is not a pass.

## Phase 05 deployment

On 2026-12-15 the owner applied `drizzle/0003_booking_lifecycle.sql` and
`scripts/sql/runtime-role.sql` to Neon in one authorized transaction. The
migration added nullable location snapshots, request fingerprints and pending
deadlines, plus indexes for scheduled expiry and media reference lookups.
Verification preserved the 24 tables, the overlap constraint, prior schema
objects and booking data. Legacy pending rows use a computed deadline.

The runtime role may read and insert bookings, status history and image
references. It may update only booking status, cancellation metadata and the
update timestamp. Booking snapshots and history stay immutable to the runtime
role. It cannot delete those records.

For a fresh deployment, apply migrations in journal order and then apply the
versioned runtime grants using the owner connection.

The expiry worker uses row locks with skip-locked processing. Confirmation and
expiration use the same booking row lock. See [production background
jobs](#production-background-jobs) for the schedule. Phase 05 scheduling settings
and their allowed ranges:

| Variable                       | Default | Range  |
| ------------------------------ | ------- | ------ |
| `BOOKING_HORIZON_DAYS`         | 30      | 1–90   |
| `BOOKING_SLOT_MINUTES`         | 15      | 5–60   |
| `BOOKING_MIN_NOTICE_MINUTES`   | 30      | 0–1440 |
| `BOOKING_PENDING_EXPIRY_HOURS` | 24      | 1–72   |

A request always closes at least one hour before the appointment
(`CONFIRM_LEAD_MINUTES`), even when the expiry hours allow longer. The minimum
notice is the professional's shortest time to answer before that, so it is
added to the hour when times are offered.

### Production background jobs

Run all three CLI commands together every 15 minutes to conserve Neon compute.
See the [production maintenance runbook](production-maintenance.md) for GitHub
Actions configuration, permissions and recovery.

On 2026-12-15 the owner applied `0004_rate_limit_cleanup.sql` to Neon. Its
`rate_limits_cleanup_idx` supports bounded batches of authentication and
application counters older than 24 hours. The existing runtime grants cover
the job. The deployment preserved the 24 tables and verified the new index and
read-only backend access as `styleup_app`.

On 2026-12-23 the owner applied `0005_waitlist_email_signups.sql` and
`0006_client_onboarding.sql` to Neon in one transaction, then re-applied
`scripts/sql/runtime-role.sql` as a single statement batch. The only privilege
changes were `SELECT, INSERT` on `world_waitlist_emails` and
`SELECT, INSERT, DELETE` on `client_worlds` for `styleup_runtime`. All seven
migration hashes match the repository, the 26 tables match a from-scratch
build, and existing rows were unchanged. A `pre-client-onboarding` Neon branch
holds the state before the change.

| Command                               | Batch                        | Monitor                                                                                 |
| ------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------- |
| `npm run bookings:expire -- 100`      | Default 100, allowed 1–200   | Nonzero exits and repeated full batches using the `expired` count                       |
| `npm run media:cleanup -- 25`         | Default 25, allowed 1–100    | Nonzero exits, the `failed` count, and repeated full batches using the `examined` count |
| `npm run rate-limits:cleanup -- 1000` | Default 1000, allowed 1–5000 | Nonzero exits and repeated full batches using the `deleted` count                       |

Use the backend checkout for the deployed release as the working directory.
Install its dependencies, including the `tsx` development dependency used by
the commands, and put that release's supported Node and npm versions on the
scheduler's PATH. Set `NODE_ENV=production`. Inject the pooled `DATABASE_URL`
for `styleup_maintenance` through the scheduler's secret store. Set
`BOOKING_PENDING_EXPIRY_HOURS` consistently with the API deployment.

For media cleanup, inject `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`,
`R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` and `R2_JURISDICTION=us` with bucket-scoped
Object Read & Write access. Use the API's media usage settings and allow outbound
access to Neon and the configured R2 endpoint. Capture each job's exit status
and output and alert on missed runs. Install
the staging-only R2 lifecycle backstop described in [security.md](security.md#phase-04-deployment-settings).

A fallback runner needs Node, npm, secret injection and outbound Neon/R2
access. Run the commands under a single host lock when using that fallback.
The Render Free web service sleeps when idle and does not support one-off jobs.
Keep the CLI workers separate from the web process. [Render Free limits](https://render.com/docs/free)
