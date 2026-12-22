/**
 * Runs inside every db test worker. Pins every database URL, secret and provider
 * setting to test values, so these tests cannot reach the real database, send
 * real email or talk to Google, whatever is in .env.local.
 */
const url = process.env.TEST_DATABASE_URL;

if (url) {
  for (const name of [
    "DATABASE_URL",
    "DATABASE_URL_UNPOOLED",
    "DATABASE_MIGRATION_URL",
  ]) {
    process.env[name] = url;
  }
  process.env.EMAIL_VERIFICATION_REQUIRED = "true";
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
  process.env.STYLEUP_PROXY_SECRET = "6a".repeat(32);
  process.env.BETTER_AUTH_SECRET = "test-only-secret-".padEnd(48, "x");
  for (const name of [
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "RESEND_API_KEY",
    "EMAIL_FROM",
    "AUTH_RATE_LIMIT_SCALE",
  ]) {
    delete process.env[name];
  }
}
