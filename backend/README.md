# StyleUp backend

The API and database for StyleUp, a beauty ecosystem with six Beauty Worlds
(Hair, Nails, Makeup, Skin, Eyes, Body). In the MVP only **Hair** is bookable;
the other five take a two-sided waitlist (clients and professionals).

The backend runs locally on port **3001**. The local frontend on port **3010**
proxies browser requests under `/api/auth/*` and `/api/v1/*`.
See [docs/architecture.md](docs/architecture.md).

**Backend MVP:** Phases 01–07 are implemented. See the
[handover](docs/handover.md) for the feature inventory, production requirements
and test coverage. Neon has five applied migrations through Phase 07, including
the rate-limit cleanup index.

Stack: Next.js 16 (App Router), TypeScript, PostgreSQL + Drizzle ORM, Better
Auth, Zod, Cloudflare R2, Vitest, Playwright.

## Setup

Requires Node.js 22.12 or later and npm.

```bash
npm install
cp .env.example .env.local   # fill in the values you need
BETTER_AUTH_URL=http://localhost:3010 npm run dev  # http://localhost:3001
curl http://localhost:3001/api/health
curl http://localhost:3010/api/v1  # after the frontend starts
```

It builds and serves the health check with no secrets. Each group of variables is
validated when something first uses it. To test browser flows through the proxy,
run `npm run dev -- --port 3010` in `../frontend`.

## Environment variables

See [.env.example](.env.example) for the full annotated list.

| Variable                                           | Needed for            | Notes                                                               |
| -------------------------------------------------- | --------------------- | ------------------------------------------------------------------- |
| `BETTER_AUTH_URL`                                  | Auth, CSRF            | The **frontend's public origin** (`http://localhost:3010` locally). |
| `BETTER_AUTH_SECRET`                               | Auth                  | 32+ characters: `openssl rand -base64 32`.                          |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`        | Optional              | Google sign-in. Both or neither.                                    |
| `RESEND_API_KEY` / `EMAIL_FROM`                    | Optional              | Transactional email. Both or neither.                               |
| `CONTACT_INBOX_EMAIL`                              | Optional              | Inbox for the `/contact` page. Needs Resend. Unset: 503.            |
| `STYLEUP_PROXY_SECRET`                             | Deployed gateway      | Same 32-byte random hex value on both servers.                      |
| `AUTH_RATE_LIMIT_SCALE`                            | Optional              | Multiplier for auth rate limits, 0.1 to 10. Default 1.              |
| `DATABASE_URL`                                     | Runtime database      | Pooled URL on serverless.                                           |
| `DATABASE_MIGRATION_URL` / `DATABASE_URL_UNPOOLED` | Migrations, seeds     | Direct URL; falls back to `DATABASE_URL`.                           |
| `DATABASE_POOL_MAX`                                | Optional              | Connections per instance. Default 5.                                |
| `TEST_DATABASE_URL`, `TEST_DATABASE_ALLOW_RESET`   | `npm run test:db`     | A disposable database. **Its schemas are dropped.**                 |
| `ALLOW_DEV_FIXTURES`                               | `npm run db:seed:dev` | Dev only.                                                           |
| `R2_*`                                             | Uploads               | Scope the token to the one bucket.                                  |
| `MEDIA_*`                                          | Optional              | Lower the default image and monthly operation budgets.              |
| `LOG_LEVEL`                                        | Optional              | Default `info`.                                                     |

`.env*` files are ignored by git, except `.env.example`.

## Scripts

| Command                                                   | Purpose                                                 |
| --------------------------------------------------------- | ------------------------------------------------------- |
| `npm run dev` / `build` / `start`                         | Development, production build, production server (3001) |
| `npm run check`                                           | Lint, format check, type check, Vitest                  |
| `npm run lint` (`:fix`), `format` (`:check`), `typecheck` | Individual checks                                       |
| `npm test`                                                | Unit, integration and (if configured) database tests    |
| `npm run test:unit` / `test:integration`                  | Subsets                                                 |
| `npm run test:db`                                         | Database and auth tests. Needs `TEST_DATABASE_URL`      |
| `node tests/proxy/verify-proxy.mjs --mode=echo\|real`     | Same-origin proxy check (needs both servers running)    |
| `npm run test:e2e`                                        | Builds, serves on port 3210, runs Playwright            |
| `npm run db:generate`                                     | Generate a migration from the schema                    |
| `npm run db:check`                                        | Check migration history                                 |
| `npm run db:migrate`                                      | **Applies migrations to the configured database**       |
| `npm run db:seed`                                         | Upsert the six Beauty Worlds                            |
| `npm run db:seed:dev`                                     | Dev fixtures (needs `ALLOW_DEV_FIXTURES=true`)          |
| `npm run db:studio`                                       | Drizzle Studio                                          |
| `npm run docs:erd`                                        | Regenerate `docs/erd.md` from the schema                |
| `npm run media:cleanup -- 25`                             | Process a bounded batch of expired or deleted media     |

The production server honors `PORT` when it is set.

`.env.local` in this checkout points at the Neon **production** branch. Check the
target before `db:migrate` or `db:seed`; use a Neon branch for experiments.

For the expiry, media and rate-limit jobs, see
[production background jobs](docs/database.md#production-background-jobs).

## Testing without a database

`npm test` needs no database: the `db` project skips itself when
`TEST_DATABASE_URL` is unset. **Skipped tests are not passes.** To run them:

```bash
# a throwaway database whose name contains "test", different from DATABASE_URL
TEST_DATABASE_URL=postgres://… TEST_DATABASE_ALLOW_RESET=true npm run test:db
```

## Documentation

- [Render deployment configuration and verification](docs/render-deployment.md)
- [Architecture](docs/architecture.md): modules, proxy, cookies, CSRF, CORS
- [Database](docs/database.md): rules, indexes, migrations, seeds
- [ERD](docs/erd.md): generated diagram of all tables
- [API conventions](docs/api-conventions.md): envelopes, pagination, errors
- [Authentication](docs/authentication.md): flows, cookies, Google, email, GlowID, rate limits
- [Frontend integration](docs/frontend-integration.md): how to build screens against it
- [OpenAPI](docs/openapi.yaml): contract for the product endpoints
- [Security](docs/security.md): controls implemented, pending and known limitations
- [Conventions for contributors and coding agents](CLAUDE.md)
