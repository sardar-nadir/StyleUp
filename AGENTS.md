# StyleUp

## Scope and repository

- StyleUp has six Beauty Worlds: Hair, Nails, Makeup, Skin, Eyes and Body. Hair
  alone is bookable in the MVP. The other five are visible with waitlists for
  Clients and Professionals. Read capabilities from `beauty_worlds`.
- Keep `frontend/` and `backend/` as independent Next.js apps in one Git repo,
  each with its own npm scripts and lockfile. Use npm. Keep workspace tooling,
  nested repositories, remotes and CI out of scope unless requested.
- The backend MVP is complete through Phase 07. Read the
  [handover](backend/docs/handover.md) for deployment checks.
  Preserve existing work, including unfinished and uncommitted changes.

## Local development and security

- Use frontend port **3010** (`npm run dev -- --port 3010`) and backend port
  **3001**. Port 3000 is occupied. Leave unrelated processes running.
- Browser requests stay on the frontend origin. Server-side rewrites proxy
  `/api/auth/*` and `/api/v1/*` via `BACKEND_INTERNAL_URL`. Set backend
  `BETTER_AUTH_URL` to the frontend's public origin (locally
  `http://localhost:3010`). Preserve first-party cookies and origin checks.
  Keep CORS disabled for the app API.
- Keep database access, secrets and server SDKs in the backend. The frontend server shares only the dedicated proxy key. Browser code may
  read public environment values only.
  Report environment settings as set or unset only. Keep secrets out of logs.
- Neon has 24 tables and five applied migrations through Phase 07. Runtime uses the restricted
  `styleup_app` role. Leave live data, migrations, seeds, roles and grants alone
  unless explicitly authorized. Use a disposable database for tests. Preserve
  database-level booking concurrency protection.
- Google OAuth is optional. Defer Resend until the client supplies a sending
  domain. Fake external providers in tests. The backend accepts client IPs only in a validated proxy assertion. Keep
  Vercel IP trust disabled until deployment verification in `backend/docs/security.md`.
- Run `npm run check` in each changed app. Report what ran, including failures
  and skips. Follow `backend/AGENTS.md` for API and database work.
