# StyleUp backend handover

The MVP supports six Beauty Worlds. Hair accepts bookings and the other five
offer Client and Professional waitlists. The backend and same-origin gateway
are ready for frontend integration with a disposable PostgreSQL database and
test providers. The production checklist below still applies.

## Endpoint inventory

Product routes are relative to `/api/v1` and use the same-origin cookie. See
[OpenAPI](openapi.yaml) for methods, schemas, error responses and OAuth and
email endpoint details.

| Frontend feature               | Paths                                                                                                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in and account recovery   | Under `/api/auth`: email registration, sign-in and sign-out, verification, password recovery and change, session list and revocation, optional Google sign-in and linking |
| Account and GlowID             | `/users/me`, `/users/me/onboarding`, `/glow-id/me`, `/glow-id/{identifier}`, `/clients/me`, `/clients/me/history`                                                         |
| World selection and waitlists  | `/worlds`, `/worlds/{slug}`, `/worlds/{slug}/waitlist`, `/waitlist/me`                                                                                                    |
| Professional setup             | Under `/professionals/me`: profile, onboarding, Worlds, locations, services, working hours, availability exceptions, and Looks                                            |
| Discovery and portfolios       | `/discovery/professionals`, `/professionals/{identifier}` and its `/portfolio`, `/services` and `/services/{serviceId}` resources, `/feed`, `/looks`, `/looks/{lookId}`   |
| Image uploads and retrieval    | `/media/uploads`, `/media/{mediaId}/complete`, `/media/{mediaId}`                                                                                                         |
| Availability and booking entry | `/professionals/{identifier}/availability`, and under each public service `/availability` and `/booking`. Look entry at `/looks/{lookId}/booking/{serviceId}`             |
| Appointment management         | `/bookings`, `/bookings/{bookingId}`, its `/confirm`, `/cancel`, `/complete`, `/no-show` operations, and `/references/{mediaId}`                                          |
| Administration                 | `/admin/users`, `/admin/users/{userId}`, `/admin/users/{userId}/disable`, `/admin/users/{userId}/reactivate`                                                              |

## Integrating screens

- Call relative paths. Follow the cookie, verification, role-routing and error
  flows in the [frontend integration guide](frontend-integration.md).
- Use the authorized upload envelope to PUT a Blob directly to private R2.
  Complete the upload, then use the media API's signed download envelope.
  Render public portfolio media and participant-only references through their
  respective API paths.
- Display advisory availability, then POST a selected service, location and
  UTC start with an idempotency key. Treat 409 as a stale slot or state conflict.
  Professionals confirm pending bookings. Booking actions and history require
  a verified participant.
- Build the share, verification and recovery pages at the frontend paths listed
  in the integration guide.

## Configuration and deployment

| Boundary           | Configuration                                                                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend server    | HTTPS `BACKEND_INTERNAL_URL`, server-only `STYLEUP_PROXY_SECRET`, and `STYLEUP_TRUST_VERCEL_IP=false` until deployed ingress checks pass                                        |
| Frontend browser   | `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_UPLOAD_ORIGIN` for the jurisdiction-specific R2 endpoint. Add `NEXT_PUBLIC_MEDIA_BASE_URL` only if needed                                |
| Backend runtime    | `BETTER_AUTH_URL` points at the frontend's public HTTPS origin, plus `BETTER_AUTH_SECRET`, the matching `STYLEUP_PROXY_SECRET` and pooled Neon `DATABASE_URL` for `styleup_app` |
| Storage            | Bucket-scoped R2 credentials and bucket, `R2_JURISDICTION=us`, production-origin CORS, and optional `MEDIA_*` ceilings                                                          |
| Optional providers | `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` for Google. `RESEND_API_KEY` and `EMAIL_FROM` after the sending domain is verified                                                |
| Owner and workers  | Owner uses `DATABASE_MIGRATION_URL`. Workers use the restricted runtime URL, the release's booking policy, and R2 credentials for media cleanup                                 |

Use the annotated [backend environment](../.env.example) and
[frontend environment](../../frontend/.env.example) examples. Follow the
[Render Free deployment guide](render-deployment.md) for dashboard settings,
runtime limits and rollout checks.

1. Neon has migrations through `0006_client_onboarding.sql`, and the live
   runtime grants include `world_waitlist_emails` and `client_worlds`.
2. Deploy the frontend and backend as separate projects. The production
   verification build command in each app is `npm run build -- --webpack`. Verify the
   [gateway and firewall](security.md#trusted-client-ip-and-backend-ingress) on
   the actual deployment. Probe backend `/api/health` for liveness and verify
   API connectivity through the frontend.
3. Verify production R2 CORS and signed upload length and replay behavior.
   Confirm the private bucket and one-day staging-only lifecycle rule.
4. Schedule [background jobs](database.md#production-background-jobs) on a
   trusted runner and monitor exit status, failed operations and backlog.
5. [Provision approved administrators](security.md#provision-an-administrator)
   using the owner procedure. Configure Resend before onboarding real users
   who need email verification or password recovery.
6. For admin communications, apply `0008_admin_communications.sql` and the
   communications grants in `scripts/sql/runtime-role.sql` before deploying the
   apps. The inbox receives submissions made after this rollout.
7. For Look thumbnails, apply `0009_look_cover_crop.sql` before deploying the
   backend, then deploy the frontend. It adds one nullable column and needs no
   new grant.

## Verified locally and pending in production

The local suite covers PostgreSQL integrity, least-privilege permissions,
authentication and RBAC, ownership and media access, quotas and booking
concurrency, cursor pagination, discovery and admin flows. The local production
proxy check covers cookies, origins, unsigned backend denial and the shared
rate-limit fallback. The R2 US endpoint and a real lifecycle were previously
verified from localhost. Live gateway behavior, firewall policy, production R2
CORS and scheduled execution need deployment verification.

The API comparison matched the methods of all 49 mounted product and health
paths, with 452 resolved local OpenAPI references. Auth paths document the
supported Better Auth workflows. Discovery plans were checked on 18,000
synthetic professionals. GlowFeed, profile portfolios and next-availability
previews use bounded queries and batched enrichment. Booking insertion
revalidates the slot under the professional lock before PostgreSQL applies
the overlap constraint. The latest release remains subject to production
latency and traffic measurements.

Presigned URLs are bearer links until expiry. Direct R2 requests and replays
are not fully metered by the application, so storage safeguards cannot
guarantee zero charges. The shared IP fallback throttles clients together
when no verified address is available. Real email verification and password
recovery remain unavailable until Resend is configured. Google OAuth is
optional.
