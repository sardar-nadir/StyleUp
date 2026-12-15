@AGENTS.md

# StyleUp backend

Beauty ecosystem with six Beauty Worlds (Hair, Nails, Makeup, Skin, Eyes, Body).
MVP: only Hair is bookable; the other five have two-sided waitlists. Two weeks;
prefer the simplest design that is secure. This folder is the API only (port
3001); the frontend is `../frontend`. Read `../CLAUDE.md` for repository rules.

Roles: `CLIENT`, `PROFESSIONAL`, `ADMIN`. Modules: auth, users, glow-id, clients,
professionals, worlds, services, media, looks, feed, discovery, availability,
bookings, waitlist, admin, audit.

State (after Phase 07): schema, migrations, seeds, authentication, RBAC, GlowID,
profiles, rate limiting, audit, Worlds, waitlists, professional onboarding and
locations, services, weekly hours, exceptions, verified media, Looks, portfolios,
GlowFeed, dynamic availability, participant-only booking, public discovery, and
minimal administrator account controls, signed ingress and bounded maintenance
are implemented. Read
`docs/architecture.md` before adding a module, `docs/database.md` before touching the
schema, `docs/authentication.md` and `docs/security.md` before touching auth,
uploads or user data, and `docs/frontend-integration.md` before changing any
response a screen depends on.

## Commands

- `npm run check` before calling work done; `npm run build` for route changes.
- `npm run test:e2e` builds and serves on port 3210.
- `npm run test:db` needs a disposable `TEST_DATABASE_URL`; it drops that
  database's schemas. Never point it at a real database. Skipped is not passed.
  `npm run check` alone skips the DB tests, so it is not proof the auth flows work.
- After any change to `server/http/auth-handler.ts` or request/response handling,
  run `tests/proxy/verify-proxy.mjs --mode=real` too: unit tests build plain
  `Request` objects and cannot catch a break that only appears under the Next.js
  server runtime (a real example was found this way).
- npm only.

## Architecture rules

- Route handlers are thin and always use `createRouteHandler`.
- Business logic goes in `modules/<m>/<m>.service.ts`, queries in
  `<m>.repository.ts`, input schemas in `<m>.schemas.ts`. Create them when needed.
- Use another module through its service.
- Tables go in `src/infrastructure/db/schema/`, re-exported from `index.ts`.
  Anything Drizzle cannot express (exclusion constraints, triggers, extensions)
  goes in a custom migration (`drizzle-kit generate --custom`). Never edit an
  applied migration. Regenerate `docs/erd.md` with `npm run docs:erd`.
- Concurrency rules live in the database. Insert and translate the error with
  `classifyDbError`; do not "check then insert". Never remove or loosen
  `bookings_no_overlap`.
- `/api/v1/*` product routes use `createRouteHandler`. The Better Auth handler at
  `/api/auth/*` is the one exception.
- `BETTER_AUTH_URL` is the frontend's public origin. Never add CORS headers or a
  credentialed wildcard.
- Read config through `src/config/env/`; add new variables to the schema there
  and to `.env.example`.
- Server modules start with `import "server-only"`.
- No DI frameworks, microservices or empty layers.

## Security rules

- Authenticate and authorize in the handler or service, next to the data. A page
  or proxy check is never enough. Ask for a permission (`requirePermission`), not a
  role; add capabilities in `modules/auth/permissions.ts`.
- Writes need `emailVerified` (`requirePermission(..., { verified: true })`).
- Public responses are explicit allowlist DTOs; private, unpublished and disabled
  records are an indistinguishable 404.
- Anything that creates an identity is one transaction and idempotent
  (`ON CONFLICT DO NOTHING` behind a unique index); never check-then-insert.
- Critical state changes write their audit row in the same transaction
  (`recordAudit(tx, …)`); observational events use `recordAuditBestEffort`. Audit
  metadata never holds tokens, passwords, emails or free text.
- Never log a request URL's query string on auth routes (tokens live there).
- A new table the API touches needs a grant in `scripts/sql/runtime-role.sql`.
- Check ownership for every record loaded by ID.
- Request bodies use `z.strictObject`. Never accept `role`, `ownerId` or `userId`
  from the client; derive them from the session.
- User-chosen roles are validated with `publicRoleSchema`. Nothing public can
  assign `ADMIN`.
- Return DTOs, not database rows.
- Expected failures throw `AppError` subclasses. Public messages hold no internals.
- Log with the request logger; always pass a message; never log bodies, tokens or
  whole user objects.
- Never use `sql.raw`, `dangerouslySetInnerHTML` or user filenames as object keys.
- No admin panel, dashboard or admin APIs unless explicitly requested.
- Never run `db:migrate`, `db:seed` or destructive SQL against a shared or
  external database without approval; `.env.local` targets Neon production
  (`DATABASE_URL` = restricted role `styleup_app`, which cannot run DDL; migrations
  and seeds use the owner via `DATABASE_MIGRATION_URL`).
- Never seed admin accounts or default credentials. Admins are provisioned out of
  band. Never print `.env` values; report only whether a variable is set.

## Code conventions

- Strict TypeScript, no `any`. Import with `@/…` across folders.
- Files `kebab-case`; types `PascalCase`; functions `camelCase`; constants
  `UPPER_SNAKE_CASE`; database columns `snake_case`.
- Tests: `tests/unit` (pure), `tests/integration` (wiring, no external services),
  `tests/db` (real PostgreSQL, opt-in), `tests/e2e` (Playwright).
