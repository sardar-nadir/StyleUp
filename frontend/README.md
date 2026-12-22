# StyleUp frontend

The web UI for StyleUp, on port **3010**. Next.js 16 (App Router), React 19,
TypeScript, Tailwind CSS 4. The public landing page is available at `/`.
See the [design system guide](docs/design-system.md) for tokens and responsive layouts.

The frontend server holds the dedicated gateway key and forwards API requests.

| Browser request | Forwarded to                         |
| --------------- | ------------------------------------ |
| `/api/auth/*`   | `${BACKEND_INTERNAL_URL}/api/auth/*` |
| `/api/v1/*`     | `${BACKEND_INTERNAL_URL}/api/v1/*`   |

Because the browser only talks to this origin, session cookies are first-party
(`HttpOnly`, `SameSite=Lax`) and no CORS is needed. The backend's
`BETTER_AUTH_URL` must be this app's public origin. See
[../backend/docs/architecture.md](../backend/docs/architecture.md).

`src/proxy.ts` reads `BACKEND_INTERNAL_URL` and signs the upstream request.
Use the same server-only `STYLEUP_PROXY_SECRET` on both deployed projects.
For local development the unverified client-IP fallback is one shared
rate-limit bucket. The [integration guide](../backend/docs/frontend-integration.md)
covers browser workflows and the pages the backend links to.

## Run

```bash
npm install
cp .env.example .env.local
npm run dev -- --port 3010  # start ../backend on 3001 too
```

| Command                              | Purpose                               |
| ------------------------------------ | ------------------------------------- |
| `npm run dev` / `build` / `start`    | Development, production build, server |
| `npm run check`                      | Lint, format check, type check        |
| `npm run lint:fix`, `npm run format` | Auto-fix                              |

## Environment

| Variable                     | Notes                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_APP_URL`        | Public. This app's origin.                                                     |
| `BACKEND_INTERNAL_URL`       | Server-side proxy target. Default `http://localhost:3001`. Required on Vercel. |
| `NEXT_PUBLIC_MEDIA_BASE_URL` | Optional. Public media origin, added to the CSP at build time.                 |
| `NEXT_PUBLIC_UPLOAD_ORIGIN`  | Optional. Direct-upload origin, added to the CSP at build time.                |

| `STYLEUP_PROXY_SECRET` | Server-only gateway key shared with the backend. |
| `STYLEUP_TRUST_VERCEL_IP` | Enable only after verifying the Vercel ingress boundary. |

## Guardrails

ESLint fails the build if code here imports `pg`, `better-auth`, `drizzle-orm`
or `@aws-sdk/*`. Only the server gateway entrypoint reads the proxy secret. Security headers (CSP, HSTS, frame denial)
are set in `next.config.ts`; the CSP currently allows inline scripts and styles.
