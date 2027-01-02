import { forgetPhotos } from "./kept-photos";
import { forgetOwnPhoto, noteOwnPhoto } from "./own-photo";
import { forgetPages } from "./page-cache";

export type AccountType = "CLIENT" | "PROFESSIONAL";

export type Account = {
  name: string;
  email: string;
  emailVerified: boolean;
  emailVerificationRequired: boolean;
  role: AccountType | "ADMIN";
  glowId: string | null;
  shareUrl: string | null;
  onboarding: { accountTypeRequired: boolean };
};

export class RequestError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
    /** Field names the server rejected (`details[].path`), never values. */
    readonly fields: string[] = [],
    /** The server's own message, matched only for codes whose text we write. */
    readonly serverMessage?: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(`Request failed (${status})`);
  }
}

type ErrorBody = {
  code?: string;
  message?: unknown;
  error?: { code?: string; message?: unknown; details?: { path?: unknown }[] };
};

function requestError(response: Response, body: ErrorBody | undefined) {
  const retry = Number(response.headers.get("retry-after"));
  const raw = body?.message ?? body?.error?.message;
  const message = typeof raw === "string" ? raw : undefined;
  const fields = (body?.error?.details ?? [])
    .map(({ path }) => (typeof path === "string" ? path : ""))
    .filter(Boolean);
  // Sign-up names the rejected fields: "Invalid registration data: name".
  const listed = /^Invalid registration data: ([\w, ]+)$/.exec(message ?? "");
  if (listed) fields.push(...listed[1]!.split(", "));
  return new RequestError(
    response.status,
    body?.error?.code ?? body?.code,
    fields,
    message,
    Number.isFinite(retry) && retry > 0 ? retry : undefined,
  );
}

export async function request<T>(
  path: `/api/${string}`,
  options?: RequestInit,
): Promise<T> {
  const reads = !options?.method || options.method === "GET";
  const response = await fetch(path, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
  }).finally(() => {
    // Whatever was changed, kept screens may now be out of date.
    if (!reads) forgetPages();
  });
  // 204: done, nothing to read (deleting an availability rule, for example).
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => undefined);
  if (!response.ok || body === undefined) throw requestError(response, body);
  noteOwnPhoto(path, body);
  return body as T;
}

export function write<T>(
  path: `/api/${string}`,
  body: object,
  method = "POST",
) {
  return request<T>(path, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Set in this browser while someone is signed in. Holds no account data. */
const MEMBER_HINT = "styleup-member";

function memberHint(next?: boolean) {
  try {
    if (next === undefined) return localStorage.getItem(MEMBER_HINT) === "1";
    if (next) localStorage.setItem(MEMBER_HINT, "1");
    else localStorage.removeItem(MEMBER_HINT);
  } catch {
    // Storage can be blocked; the hint only saves a round trip.
  }
  return false;
}

/** Whether this browser last saw someone signed in; the server confirms it. */
export const signedInHere = () => memberHint();

async function fetchAccount(): Promise<Account | null> {
  const me = () => request<{ data: Account }>("/api/v1/users/me");
  try {
    // The guest-safe endpoint returns null and renews the session cookie. The
    // product account DTO decides role and verification status. Someone who was
    // signed in here before gets both at once instead of one after the other.
    const session = request<unknown>("/api/auth/get-session");
    if (memberHint()) {
      const [active, { data }] = await Promise.all([session, me()]);
      return active === null ? null : data;
    }
    if ((await session) === null) return null;
    return (await me()).data;
  } catch (error) {
    if (error instanceof RequestError && error.status === 401) return null;
    throw error;
  }
}

let known: Account | undefined;
let checking: Promise<Account | null> | undefined;

/**
 * The account last confirmed in this tab, so moving between screens doesn't
 * wait for the server again. Only for showing screens: the backend checks the
 * session on every request. Accounts that still have a step to finish are
 * never remembered, so that step is always checked afresh.
 */
export const knownAccount = () => known;

/** Asks the server who is signed in. */
export function getAccount() {
  const check: Promise<Account | null> = fetchAccount().then(
    (account) => {
      // A newer check, or signing out, has replaced this one.
      if (checking !== check) return account;
      checking = undefined;
      memberHint(account !== null);
      const next =
        account && accountDestination(account) === "/glowid"
          ? account
          : undefined;
      // Someone else, or nobody, is signed in now.
      if (known && known.email !== account?.email) {
        forgetPages();
        forgetPhotos();
      }
      // The same account keeps its identity, so screens don't render again.
      if (JSON.stringify(next) !== JSON.stringify(known)) known = next;
      return known ?? account;
    },
    (error: unknown) => {
      if (checking === check) checking = undefined;
      throw error;
    },
  );
  checking = check;
  return check;
}

/** The check already under way, or a new one, so one screen asks only once. */
export const currentAccount = () => checking ?? getAccount();

export async function signOut() {
  await write("/api/auth/sign-out", {});
  forgetPages();
  forgetPhotos();
  forgetOwnPhoto();
  known = undefined;
  checking = undefined;
  memberHint(false);
}

export async function getAuthPolicy(signal?: AbortSignal) {
  const { data } = await request<{
    data: {
      emailVerificationRequired: boolean;
      passwordRecoveryAvailable: boolean;
    };
  }>("/api/v1/auth-policy", { signal });
  return data;
}

/** Straight to their own page; `/glowid` has to look up whose it is first. */
export const ownGlowIdPath = (account: Account | null | undefined) =>
  account?.glowId ? `/glowid/${encodeURIComponent(account.glowId)}` : "/glowid";

export function accountDestination(account: Account | null) {
  if (!account) return "/login";
  if (account.role === "ADMIN")
    return account.emailVerified ? "/admin" : "/verify-email";
  if (account.onboarding.accountTypeRequired) return "/signup";
  if (!account.emailVerified && account.emailVerificationRequired !== false)
    return "/verify-email";
  return "/glowid";
}

/**
 * What the person can do about a rejected field, keyed by the server's field
 * name (the first segment of `details[].path`). Fields a person cannot fix,
 * such as an upload's purpose, are left out so the action's own message shows.
 */
const FIELD_MESSAGES: Record<string, string> = {
  name: "Enter your full name, up to 100 characters.",
  displayName: "Enter your name, up to 80 characters.",
  email: "Enter a valid email address, like name@example.com.",
  password: "Use a password of 10 to 128 characters.",
  glowId:
    "Choose a GlowID with 3 to 30 letters, numbers, periods, underscores or hyphens. Some names are reserved.",
  accountType: "Choose whether you’re joining as a client or a professional.",
  bio: "Your bio is too long. Shorten it and try again.",
  city: "Enter a place name of 80 characters or fewer.",
  label: "Give this location a shorter name.",
  addressLine1: "Check the street address.",
  addressLine2: "Check the second address line.",
  region: "Check the state or region.",
  postalCode: "Check the ZIP or postal code.",
  countryCode: "Choose a country from the list.",
  businessName: "Use 120 characters or fewer for your business name.",
  websiteUrl: "Enter a full website address that starts with https://.",
  timezone: "Choose a time zone from the list.",
  worlds: "Choose your Beauty Worlds from the list.",
  avatarMediaId: "Your photo didn’t finish saving. Choose it again.",
  contentType: "Choose a JPG, PNG, WebP or HEIC photo.",
  sizeBytes: "This photo is too large. Choose one under 5 MB.",
};

/** The server's password rules, in the words the sign-up form uses. */
const PASSWORD_MESSAGES: [RegExp, string][] = [
  [/at least/i, "Use at least 10 characters for your password."],
  [/at most/i, "Use 128 characters or fewer for your password."],
  [
    /too common/i,
    "This password is too common. Choose a longer or less predictable one.",
  ],
  [/email/i, "Your password can’t contain your email address."],
  [/repeated/i, "Your password can’t be one character repeated."],
];

function waitMessage(seconds?: number) {
  if (!seconds) return "Too many attempts. Wait a few minutes, then try again.";
  if (seconds <= 60) return "Too many attempts. Try again in a minute.";
  const minutes = Math.ceil(seconds / 60);
  return `Too many attempts. Try again in ${minutes} minutes.`;
}

export function errorMessage(error: unknown, fallback: string) {
  if (error instanceof TypeError)
    return "We couldn’t connect to StyleUp. Check your connection and try again.";
  if (!(error instanceof RequestError)) return fallback;

  if (error.status === 429) return waitMessage(error.retryAfterSeconds);
  if (error.code === "PASSWORD_RECOVERY_UNAVAILABLE")
    return "Password recovery is temporarily unavailable.";
  if (error.status >= 500)
    return "StyleUp is temporarily unavailable. Try again in a moment.";

  switch (error.code) {
    case "PASSWORD_UNCHANGED":
      return "Choose a password that is different from your current one.";
    case "WEAK_PASSWORD":
      return (
        PASSWORD_MESSAGES.find(([rule]) =>
          rule.test(error.serverMessage ?? ""),
        )?.[1] ?? "Choose a stronger password."
      );
    case "PASSWORD_TOO_SHORT":
      return "Use at least 10 characters for your password.";
    case "PASSWORD_TOO_LONG":
      return "Use 128 characters or fewer for your password.";
    case "INVALID_EMAIL":
      return FIELD_MESSAGES.email!;
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "There’s already an account with this email. Sign in or reset your password.";
    case "INVALID_GLOW_ID":
      return FIELD_MESSAGES.glowId!;
    case "GLOW_ID_TAKEN":
      return "This GlowID is already taken. Try another.";
    // The backend doesn't accept this site's address: a setup fault, not the
    // person's details.
    case "INVALID_ORIGIN":
    case "MISSING_OR_NULL_ORIGIN":
    case "INVALID_CALLBACK_URL":
      return "StyleUp can’t accept requests from this address. Your details aren’t the problem.";
    case "INVALID_EMAIL_OR_PASSWORD":
      return "The email or password is incorrect.";
    case "INVALID_TOKEN":
    case "TOKEN_EXPIRED":
    case "PASSWORD_RESET_TOKEN_INVALID":
      return "This link has expired or has already been used. Request a new one.";
    case "EMAIL_NOT_VERIFIED":
      return "Verify your email before continuing.";
    case "VALIDATION_ERROR":
    case "INVALID_REQUEST": {
      const field = error.fields
        .map((path) => path.split(".")[0]!)
        .find((name) => name in FIELD_MESSAGES);
      return field ? FIELD_MESSAGES[field]! : fallback;
    }
    default:
      return fallback;
  }
}
