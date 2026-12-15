<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# StyleUp backend

The backend MVP is implemented through Phase 07. Neon has migrations 0000–0004 and
the restricted runtime grants.
Coordinate booking and schedule edits through the
professional profile lock and preserve appointment snapshots and media references.

## Architecture and contracts

- Keep the feature-based modular monolith on Next.js App Router with PostgreSQL
  (Neon), Drizzle, Better Auth, Zod, Cloudflare R2 and Pino. Use thin handlers,
  feature services for rules, repositories for queries, schemas for validation
  and explicit DTOs. Call other modules through their services. Keep server
  modules marked `server-only`. Avoid empty layers and DI frameworks.
- Wrap versioned REST handlers under `/api/v1/*` in `createRouteHandler` for
  request IDs, CSRF, error mapping and no-store responses. Better Auth uses its
  own handler and envelope at `/api/auth/*`. Apply existing rate limiters.
- Use `{ data }` success envelopes, keyset pagination (`meta.limit`,
  `meta.nextCursor`), allowlisted sorting and stable `AppError` codes. Send UTC
  ISO 8601 timestamps and integer minor units plus ISO 4217 currency. Keep
  `docs/openapi.yaml` and `docs/frontend-integration.md` aligned with routes.
- Use strict TypeScript, `@/` for cross-folder imports and kebab-case filenames.
  Use PascalCase types, camelCase functions, UPPER_SNAKE_CASE constants and
  snake_case database columns. Read environment values via `src/config/env/`
  and document new variables in `.env.example`.

## Authorization, privacy and integrity

- Use `requirePermission` near the data, and verify ownership for each
  ID-addressed record. Require verified email for protected writes. Validate
  bodies with `z.strictObject` and derive ownership from the session. Public
  registration accepts only `CLIENT` or `PROFESSIONAL` via `publicRoleSchema`.
  Provision admins out of band. Keep admin endpoints within approved scope.
- Private, unpublished, disabled and missing public profiles share a 404.
  Return public allowlist DTOs. Show only active public-profile locations and
  disclose street-level details and coordinates only with owner opt-in.
  Keep publishing and booking readiness distinct and derive them from data.
- Provision identity idempotently in a transaction using database uniqueness.
  Record critical audit events with `recordAudit(tx, …)` in the same transaction.
  Use `recordAuditBestEffort` for observational events. Use the request logger
  with a message. Exclude secrets, bodies, full user objects and auth query
  strings from logs. Keep audit metadata free of credentials, emails and free text.
- Keep tables and exports in `src/infrastructure/db/schema/`. Preserve
  `bookings_no_overlap`, composite ownership foreign keys, immutable GlowIDs,
  append-only audit and one-primary-location uniqueness. Use constraints for
  concurrent writes and map database errors with `classifyDbError`.
  Use parameterized Drizzle queries. Keep applied migrations intact, use custom
  migrations for SQL the DSL cannot express, and regenerate `docs/erd.md` after
  schema changes. Version minimum grants in `scripts/sql/runtime-role.sql`.
- Keep R2 private and scoped. Use server-generated keys, validate upload size
  and signature before publication, and strip image EXIF. Avoid
  `dangerouslySetInnerHTML` and validate user URLs.

## Verification

- Read `docs/architecture.md`, `docs/api-conventions.md` and the relevant
  database, authentication, security and frontend integration docs before edits.
- Run `npm run check` and `npm run build` for route changes. Use Vitest in
  `tests/unit`, `tests/integration` and `tests/db`, and Playwright in
  `tests/e2e` (port 3210). Database tests drop schemas and require a disposable
  `TEST_DATABASE_URL` and `TEST_DATABASE_ALLOW_RESET=true`.
- For auth handler or HTTP request/response changes, also run
  `node tests/proxy/verify-proxy.mjs --mode=real` through both apps with a
  disposable database. Follow the root rules for local ports and secrets.
