# StyleUp

A beauty ecosystem with six Beauty Worlds: **Hair, Nails, Makeup, Skin, Eyes,
Body**. In the MVP only **Hair** is bookable. The other five are visible and take
a two-sided waitlist (clients and professionals).

Two independent Next.js apps in one git repository. No Turborepo, Nx or npm
workspaces: each app has its own `package.json`, lockfile and `node_modules`.

| App                    | Port | Purpose                                                      |
| ---------------------- | ---- | ------------------------------------------------------------ |
| [frontend/](frontend/) | 3010 | Web UI. Proxies `/api/auth/*` and `/api/v1/*` to the backend |
| [backend/](backend/)   | 3001 | API, Better Auth, PostgreSQL (Drizzle), Cloudflare R2        |

```
Browser ──▶ frontend :3010 ──(server-side rewrite)──▶ backend :3001 ──▶ PostgreSQL
```

The browser only talks to the frontend origin, so session cookies are first-party
and there is no CORS. The frontend server holds only the dedicated gateway key. The backend holds
database, authentication, email, and storage credentials.
Details: [backend/docs/architecture.md](backend/docs/architecture.md).

## Backend MVP

Phases 01–07 cover identity, waitlists, professional onboarding and scheduling,
private media, Looks and GlowFeed, availability and booking, discovery, and
minimal admin tools. The [backend handover](backend/docs/handover.md) describes
verified behavior, integration contracts, and launch actions. The frontend
supplies the same-origin gateway and a landing page.

## Run it

Requires Node.js 22.12 or later and npm.

```bash
# terminal 1
cd backend && npm install && cp .env.example .env.local   # fill in values
BETTER_AUTH_URL=http://localhost:3010 npm run dev           # http://localhost:3001

# terminal 2
cd frontend && npm install && cp .env.example .env.local
npm run dev -- --port 3010                                 # http://localhost:3010
```

Checks: `curl http://localhost:3001/api/health`, then
`curl http://localhost:3010/api/v1` (the version endpoint through the proxy).

Quality gate in each app: `npm run check`.

## Documentation

- [CLAUDE.md](CLAUDE.md): rules for contributors and coding agents
- [backend/README.md](backend/README.md), [frontend/README.md](frontend/README.md)
- [backend/docs/](backend/docs/): architecture, database, ERD, security, API conventions,
  [authentication](backend/docs/authentication.md),
  [frontend integration](backend/docs/frontend-integration.md), [OpenAPI](backend/docs/openapi.yaml)
