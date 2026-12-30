/**
 * Brings a guest back to the page they were on or tried to open (GlowFeed,
 * Explore, a profile, a Look or a booking) after they sign in or join. Only
 * those StyleUp paths are kept, so this can never redirect off-site. A path
 * holds what was on screen (a search, a service, a time), nothing private,
 * and it expires after an hour.
 */
const KEY = "styleup.return-to";
const TTL_MS = 60 * 60 * 1000;
const MEMBER_PATH =
  /^\/(?:glowfeed(?:\/picks\/[A-Za-z0-9_-]{1,60})?|explore|looks\/[A-Za-z0-9_-]{3,64}|(?:glowid|p|book)\/[A-Za-z0-9][A-Za-z0-9._-]{2,63})(\?[A-Za-z0-9_\-=&.:%+]*)?$/;
const LOOK_BOOKING_ANCHOR = "#book-this-look";

const hasLookBookingAnchor = (path: string) =>
  path.startsWith("/looks/") && path.endsWith(LOOK_BOOKING_ANCHOR);

export function isReturnPath(value: unknown): value is string {
  if (typeof value !== "string") return false;
  return MEMBER_PATH.test(
    hasLookBookingAnchor(value)
      ? value.slice(0, -LOOK_BOOKING_ANCHOR.length)
      : value,
  );
}

/** True for a booking someone started, which only clients can finish. */
export const isBookingPath = (path: string) =>
  path.startsWith("/book/") ||
  hasLookBookingAnchor(path) ||
  (path.startsWith("/looks/") && /[?&]step=(?:time|review)(?:&|$)/.test(path));

export const bookingSignInHref = (path: string) =>
  `/login?role=client&${new URLSearchParams({ booking: path })}`;

/** The page as it is on screen, with its search, for coming back to it. */
export function currentPath() {
  const path = `${location.pathname}${location.search}`;
  const withHash = path + location.hash;
  return hasLookBookingAnchor(withHash) ? withHash : path;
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

/** Back where they were headed: nothing left to return to. */
export function returned() {
  if (peekReturn() === currentPath()) forgetReturn();
}
