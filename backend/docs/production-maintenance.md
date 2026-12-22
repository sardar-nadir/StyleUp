# Production maintenance on GitHub Actions

[Production maintenance](../../.github/workflows/production-maintenance.yml)
starts at minutes 02, 17, 32 and 47 UTC. It runs the existing booking, media
and rate-limit commands in sequence. A failed worker retries once after ten
seconds. Later workers still run after a failure, and the workflow reports each
outcome. Attempts are limited to 90, 180 and 60 seconds respectively. The job has
a 14-minute limit. Scheduled and manual runs share a concurrency group so they
cannot run together. Keep this workflow as the sole production scheduler.

## Configure after approval

1. Use the existing production `styleup_maintenance` login. Its grants are
   recorded in [maintenance-role.sql](../scripts/sql/maintenance-role.sql).
   For a new database, have an authorized administrator verify the Neon branch
   and database, then provision a fresh login with these grants and a generated
   password using Neon's supported password initialization. The SQL is a
   fresh-role template and intentionally fails if the login already exists.
2. In **Settings → Environments**, create `production-maintenance`. Restrict
   deployment branches to the `main` branch and protect changes to its workflow.
   Add these environment secrets. Keep the scheduler's R2 Object Read & Write
   token scoped to the private `styleup-media` bucket and separate from the API
   token when possible.

   | Secret                     | Value                                                                                                           |
   | -------------------------- | --------------------------------------------------------------------------------------------------------------- |
   | `MAINTENANCE_DATABASE_URL` | Pooled Neon connection URL for `styleup_maintenance` with `sslmode=verify-full`. `channel_binding` is optional. |
   | `R2_ACCOUNT_ID`            | Account for `styleup-media`                                                                                     |
   | `R2_ACCESS_KEY_ID`         | Bucket-scoped R2 access key ID                                                                                  |
   | `R2_SECRET_ACCESS_KEY`     | Matching R2 secret key                                                                                          |

   Keep credentials out of workflow inputs, commit history and diagnostics. The
   workflow sets the US jurisdiction and gives R2 secrets only to media cleanup.
   Set the environment variable `BOOKING_PENDING_EXPIRY_HOURS` if Render uses a
   value other than the default `24`.

3. After reviewing and merging the workflow on `main`, add the repository
   Actions variable `STYLEUP_MAINTENANCE_ENABLED=true` under **Settings → Secrets
   and variables → Actions → Variables**. Leave
   `STYLEUP_MAINTENANCE_SCHEDULE_ENABLED` unset. Use **Actions → Production
   maintenance → Run workflow** on `main` and confirm each worker succeeds.
   A manual production run processes real due records.
4. After confirming the manual run and reviewing current Neon usage, set the
   repository variable `STYLEUP_MAINTENANCE_SCHEDULE_ENABLED=true`. Set it to
   `false` to pause scheduled work while keeping manual recovery available.
   Set `STYLEUP_MAINTENANCE_ENABLED=false` to block both kinds of future runs.

## Monitor and recover

Review the job summary and worker counts. Alert on failures, missed runs, and
repeated full batches. GitHub can delay or drop scheduled events and disable
scheduled workflows after 60 days of public repository inactivity. Re-enable
if needed and dispatch a manual run. The workers select current due rows, so
missed intervals need no replay. Repeat bounded manual runs as needed for a
backlog. Media failures are deferred by five minutes and remain eligible for a
later run. Keep the existing staging-only R2 lifecycle rule in place.

Booking availability ignores expired pending holds before this job runs.
Booking creation processes overlapping expired holds in its transaction before
inserting a replacement, under the existing booking concurrency controls.

To change the cadence, update the workflow's cron to `2-59/5 * * * *` after
reviewing Neon capacity. Five-minute database activity can keep a Neon Free
compute awake between invocations. Keep recovery runs in the same workflow.
[GitHub scheduling behavior](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
