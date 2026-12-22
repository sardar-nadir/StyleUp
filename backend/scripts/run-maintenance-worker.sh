#!/usr/bin/env bash
set -euo pipefail

seconds=$1
shift

# Verify the restricted connection before starting any process that uses pg.
node --input-type=module <<'JS'
try {
  const url = new URL(process.env.DATABASE_URL);
  const modes = url.searchParams.getAll('sslmode');
  const keys = [...url.searchParams.keys()];
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      url.username !== 'styleup_maintenance' || !url.password ||
      !/^[a-z0-9-]+-pooler\.[a-z0-9.-]+\.neon\.tech$/i.test(url.hostname) ||
      modes.length !== 1 || modes[0] !== 'verify-full' ||
      keys.some(key => !['sslmode', 'channel_binding'].includes(key)) ||
      process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') throw new Error();
} catch {
  console.error('Maintenance requires a pooled Neon URL for styleup_maintenance with certificate verification.');
  process.exitCode = 1;
}
JS

if timeout --kill-after=5s "${seconds}s" "$@"; then
  exit 0
fi
printf 'Worker failed or timed out. Retrying once in 10 seconds.\n' >&2
sleep 10
timeout --kill-after=5s "${seconds}s" "$@"
