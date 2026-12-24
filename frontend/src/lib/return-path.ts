/**
 * Brings a guest back to the booking they started after they sign in or join.
 * Only StyleUp booking paths are kept, so this can never redirect off-site.
 * The path holds the chosen service, place and time, nothing private, and it
 * expires after an hour.
 */
const KEY = "styleup.return-to";
const TTL_MS = 60 * 60 * 1000;
const BOOKING_PATH = /^\/book\/[A-Za-z0-9_-]{3,40}(\?[A-Za-z0-9_\-=&.:%]*)?$/;

export function isReturnPath(value: unknown): value is string {
  return typeof value === "string" && BOOKING_PATH.test(value);
}

export function rememberReturn(path: string) {
  if (!isReturnPath(path)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
  } catch {
    // Storage can be unavailable (private modes); the guest starts again.
  }
}

export function peekReturn(): string | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as {
      path?: unknown;
      at?: unknown;
    } | null;
    if (
      saved &&
      typeof saved.at === "number" &&
      Date.now() - saved.at < TTL_MS &&
      isReturnPath(saved.path)
    )
      return saved.path;
    if (saved) localStorage.removeItem(KEY);
  } catch {
    // Unreadable storage counts as nothing saved.
  }
  return undefined;
}

export function forgetReturn() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
