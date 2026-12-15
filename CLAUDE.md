# StyleUp

Beauty ecosystem, six Beauty Worlds (Hair, Nails, Makeup, Skin, Eyes, Body). MVP:
only Hair is bookable; the other five are waitlist-only (clients and
professionals). Two-week MVP. Prefer the simplest design that is secure.

Backend Phases 01–07 are implemented. The [handover](backend/docs/handover.md)
records production checks. Neon has the Phase 07 rate-limit cleanup index.

## Repository

- `frontend/` Next.js, port 3010. `backend/` Next.js API, port 3001. Independent
  apps, each with its own `package.json`, lockfile, `CLAUDE.md` and `README.md`.
  Read the CLAUDE.md of the app you are changing.
- One git repository at this root. Do not create nested repositories, add
  Turborepo/Nx/workspaces, or add a GitHub remote or CI unless asked.
- npm only. Run `npm run check` inside the app you changed.

## Boundaries

- The browser calls only the frontend origin. The frontend rewrites `/api/auth/*`
  and `/api/v1/*` to the backend (`BACKEND_INTERNAL_URL`). No CORS, no calls to
  `:3001` from browser code.
- Database, Better Auth, email and R2 credentials stay in the backend. The
  frontend server proxy alone reads the shared gateway key.
- The backend's `BETTER_AUTH_URL` is the frontend's public origin. Use frontend
  port 3010 locally and leave unrelated processes running.
- Rate limits use the verified gateway assertion or the shared fallback. Enable
  Vercel IP trust only after checking the deployed edge (`backend/docs/security.md`).

## Hard rules

- No migrations, seeds or destructive SQL against a shared or external database
  without explicit approval. `backend/.env.local` targets Neon production: its
  `DATABASE_URL` is the restricted runtime role `styleup_app`; the owner connection is
  `DATABASE_MIGRATION_URL`. Role and privilege changes need explicit approval.
- Use an isolated database for tests. Never run destructive tests on real data.
- No default or seeded admin credentials. Public registration never yields ADMIN.
- Never print `.env` values, connection strings or keys. Report set/unset only.
- Do not weaken a security control for development convenience.
- Roles, privileges and credentials of a shared database (for example the least
  privilege runtime role) are changed only with explicit approval.
- Real third-party services (Google, Resend) are never contacted from tests; report
  them as unverified until run with real credentials.
- Never claim a test, build or migration passed unless it actually ran. A skipped
  test is not a pass.
- Do not start work from a later phase than the one requested.
