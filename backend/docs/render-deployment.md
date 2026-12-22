# Deploy the StyleUp backend to Render Free

## Render dashboard

Create a **Web Service** for the backend. Keep the frontend as a separate
Next.js server deployment.

| Setting            | Value                                                 |
| ------------------ | ----------------------------------------------------- |
| Repository         | `sardar-nadir/StyleUp`                                |
| Branch             | `main`                                                |
| Root Directory     | `backend`                                             |
| Language / Runtime | `Node`                                                |
| Instance Type      | `Free`                                                |
| Region             | Closest available region to the existing Neon primary |
| Build Command      | `npm ci --include=dev && npm run build -- --webpack`  |
| Start Command      | `npm start`                                           |
| Health Check Path  | `/api/health`                                         |
| Pre-Deploy Command | Leave blank                                           |
| Auto-Deploy        | `Off` for the initial rollout                         |

Render supplies `PORT` (default `10000`). The production start script binds to
`0.0.0.0` and defaults to port `3001` when `PORT` is unset. Local development
uses `3010` for the frontend and `3001` for the backend. `GET /api/health`
requires no gateway assertion or database connection and returns only
`{"data":{"status":"ok"}}`.
[Render web service setup](https://render.com/docs/web-services)

## Environment variables

Set these in the Render backend's environment. Render makes them available at
build and run time. Keep secrets in the dashboard and out of build output.

| Backend variable                           | Value                                                                 |
| ------------------------------------------ | --------------------------------------------------------------------- |
| `NODE_VERSION`                             | `24.24.0`                                                             |
| `NODE_ENV`                                 | `production`                                                          |
| `DATABASE_URL`                             | Existing pooled Neon URL for `styleup_app` with `sslmode=verify-full` |
| `DATABASE_POOL_MAX`                        | `2`                                                                   |
| `BETTER_AUTH_URL`                          | Frontend's public HTTPS origin, without a path                        |
| `BETTER_AUTH_SECRET`                       | Deployment-specific auth secret of at least 32 characters             |
| `STYLEUP_PROXY_SECRET`                     | Deployment gateway key shared with the frontend server                |
| `R2_ACCOUNT_ID`                            | Cloudflare account for the existing bucket                            |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Existing bucket-scoped Object Read & Write credentials                |
| `R2_BUCKET_NAME`                           | `styleup-media`                                                       |
| `R2_JURISDICTION`                          | `us`                                                                  |

Set these on the separate frontend deployment.

| Frontend variable           | Value                                                              |
| --------------------------- | ------------------------------------------------------------------ |
| `BACKEND_INTERNAL_URL`      | Backend HTTPS origin, for example `https://<service>.onrender.com` |
| `STYLEUP_PROXY_SECRET`      | The same server-only deployment gateway key                        |
| `STYLEUP_TRUST_VERCEL_IP`   | `false` until the deployed header boundary is verified             |
| `NEXT_PUBLIC_APP_URL`       | Frontend's public HTTPS origin, matching `BETTER_AUTH_URL`         |
| `NEXT_PUBLIC_UPLOAD_ORIGIN` | `https://<account-id>.us.r2.cloudflarestorage.com`                 |

The gateway key for this rollout is stored in the Git-ignored
`backend/.env.render.local` in the preparation checkout. Copy its value directly
to the two server secret stores. Keep it separate from local development keys
and any `NEXT_PUBLIC_*` variable. Rebuild the frontend after changing its public
origins. For the private R2 bucket, leave `R2_PUBLIC_BASE_URL` and
`NEXT_PUBLIC_MEDIA_BASE_URL` unset.

See the [backend environment example](../.env.example) for optional logging,
media, booking and provider settings. Set both `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` if enabling Google. Set `RESEND_API_KEY` and `EMAIL_FROM`
after verifying a sending domain. Email verification and password recovery require that configuration.

Set `EMAIL_VERIFICATION_REQUIRED=false` in **Render → backend service →
Environment** to temporarily allow Clients and Professionals to use StyleUp
before Resend is ready. Deploy the backend configuration for it to take effect.
After verifying the email provider, set `EMAIL_VERIFICATION_REQUIRED=true` or
remove it and redeploy the backend. Existing unverified accounts will need to
verify before using protected features. Vercel's frontend needs no additional
variable. It reads the policy through the signed API proxy. Deploy the updated
backend before deploying the frontend. Password recovery still needs Resend,
and administrator access and social account linking still require verification.

## Runtime limits and release checks

- The build installs dependencies and compiles the app. Database pools open on
  first use. Neon already has migrations `0000`–`0004` and the runtime grants.
  Keep owner URLs (`DATABASE_MIGRATION_URL`, `DATABASE_URL_UNPOOLED`),
  `TEST_DATABASE_URL`, fixture flags, migrations and seeds out of the web service
  configuration and deploy commands. Apply future approved migrations separately.
- Render Free has 512 MB RAM and 0.1 CPU. Start with two connections per Node
  process through the Neon pooler. The pool releases idle connections after five
  seconds and limits connection acquisition to ten seconds. Image verification
  holds one connection while it processes up to 5 MB of staged input, with a
  32-megapixel decode ceiling, a 1920-pixel output edge and a 16 MB libvips cache
  without file caching. The cache limit does not cap total decode memory.
  Discovery uses pages of up to 50 results, batched enrichment and a five-second
  statement timeout. Measure peak RSS, upload verification latency and discovery
  latency together before opening traffic.
  [Render compute plans](https://render.com/docs/compute-plans)
- The app stores durable state in Neon and R2. The filesystem is ephemeral.
  Render Free sleeps after 15 minutes idle and can take about a minute to wake.
  The plan can suspend services for unusually high outbound traffic. Schedule
  the [CLI maintenance jobs](database.md#production-background-jobs) on a trusted
  runner with the restricted role. The web service does not need a disk or a job
  endpoint. [Render Free limits](https://render.com/docs/free)
- After deployment, check the public health endpoint, reject unsigned requests
  to backend auth and versioned APIs, and verify sign-in and a protected write
  through the frontend origin. Check that cookies are `Secure` and `HttpOnly` and
  that cross-origin writes fail. Keep client IP trust disabled and verify the
  [signed gateway](security.md#trusted-client-ip-and-backend-ingress) on the final
  topology. Configure the private bucket's
  [production-origin CORS and staging lifecycle](security.md#phase-04-deployment-settings)
  and verify a direct upload from the deployed frontend.
