/**
 * Drives the real application handlers (auth handler, v1 route handlers, real
 * Better Auth on the real Drizzle adapter) with plain Request objects. Nothing
 * here is mocked except the email transport (an in-memory mailbox, selected
 * automatically under NODE_ENV=test).
 */
import { NextRequest } from "next/server";

import { testMailbox } from "@/infrastructure/email/test-transport";
import { handleAuthRequest } from "@/server/http/auth-handler";

import { attestTestRequest } from "./proxy-fixture";

export const ORIGIN = "http://localhost:3000";
export const PASSWORD = "orbit-lantern-quartz-91";

type RouteHandler = (
  request: NextRequest,
  segment: { params: Promise<never> },
) => Promise<Response>;

interface CallOptions {
  body?: unknown;
  cookie?: string;
  origin?: string | null;
  ip?: string;
  headers?: Record<string, string>;
  params?: Record<string, string>;
}

function buildRequest(method: string, path: string, o: CallOptions): Request {
  const headers = new Headers({ ...o.headers });
  if (o.origin !== null) headers.set("origin", o.origin ?? ORIGIN);
  if (o.cookie) headers.set("cookie", o.cookie);
  const url = `${ORIGIN}${path}`;
  attestTestRequest(headers, method, url, o.ip);
  let body: string | undefined;
  if (o.body !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(o.body);
  }
  return new Request(url, { method, headers, body });
}

/** A Better Auth endpoint, e.g. auth("POST", "/sign-in/email", { body }). */
export function auth(
  method: "GET" | "POST",
  path: string,
  o: CallOptions = {},
) {
  return handleAuthRequest(buildRequest(method, `/api/auth${path}`, o), method);
}

/** A v1 route handler: api(route.GET, "GET", "/api/v1/users/me", { cookie }). */
export function api(
  handler: RouteHandler,
  method: string,
  path: string,
  o: CallOptions = {},
) {
  const request = buildRequest(method, path, o);
  return handler(new NextRequest(request), {
    params: Promise.resolve(o.params ?? {}) as Promise<never>,
  });
}

// Response bodies are untyped JSON; tests assert on their shape directly.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const json = async <T = Record<string, any>>(r: Response): Promise<T> =>
  (await r.json()) as T;

/** `name=value` pairs of every Set-Cookie, ready for a Cookie header. */
export function cookieOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .filter((c) => c && !c.endsWith("="))
    .join("; ");
}

let n = 0;
export const uniqueEmail = (prefix = "user") =>
  `${prefix}${(n += 1)}-${Math.random().toString(36).slice(2, 8)}@example.com`;

export interface Registered {
  email: string;
  cookie: string;
  status: number;
}

export async function register(
  accountType: "CLIENT" | "PROFESSIONAL" = "CLIENT",
  overrides: Record<string, unknown> = {},
): Promise<Registered> {
  const email =
    (overrides.email as string | undefined) ??
    uniqueEmail(accountType.toLowerCase());
  const response = await auth("POST", "/sign-up/email", {
    body: {
      name: "Test Person",
      email,
      password: PASSWORD,
      accountType,
      ...overrides,
    },
  });
  return { email, cookie: cookieOf(response), status: response.status };
}

export async function login(email: string, password = PASSWORD, ip?: string) {
  const response = await auth("POST", "/sign-in/email", {
    body: { email, password },
    ip,
  });
  return { response, cookie: cookieOf(response) };
}

/** Marks an email as verified directly (for tests that are not about verification). */
export async function markVerified(email: string) {
  const { getPool } = await import("./helpers");
  await getPool().query(
    `UPDATE users SET email_verified = true WHERE email = $1`,
    [email.toLowerCase()],
  );
}

export const mailbox = testMailbox;
