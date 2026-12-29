// Verifies the same-origin proxy (frontend rewrites /api/auth/* and /api/v1/* to
// the backend) end to end. Needs two servers already running:
//   --mode=echo  the frontend + tests/proxy/echo-backend.mjs (what is forwarded)
//   --mode=real  the frontend + the real backend on a throwaway database
// Run both servers with the same test-only STYLEUP_PROXY_SECRET.
// Usage: node tests/proxy/verify-proxy.mjs --mode=echo|real [--frontend=http://localhost:3010]
// Exits non-zero if any check fails. Prints no secrets.

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")),
);
const mode = args.mode;
const FRONT = args.frontend ?? "http://localhost:3010";
const BACK = args.backend ?? "http://localhost:3001";
const EVIL = "https://evil.example";

let failures = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  [${detail}]` : ""}`,
  );
};
const info = (name, value) => console.log(`INFO  ${name}: ${value}`);

const call = (
  path,
  { method = "GET", body, headers = {}, origin = FRONT, cookie } = {},
) =>
  fetch(`${FRONT}${path}`, {
    method,
    redirect: "manual",
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(origin ? { origin } : {}),
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

const cookiePairs = (response) =>
  response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .filter((c) => !c.endsWith("="))
    .join("; ");

async function echoMode() {
  const res = await call("/api/auth/anything?x=1", {
    method: "POST",
    body: { a: 1 },
    cookie: "__Secure-styleup.session_token=abc",
    headers: {
      "x-forwarded-for": "6.6.6.6",
      "x-forwarded-host": "evil.example",
      "x-forwarded-proto": "http",
    },
  });
  const seen = await res.json();
  const h = seen.headers;
  check(
    "auth path is forwarded with its prefix and query",
    seen.url === "/api/auth/anything?x=1",
    seen.url,
  );
  check(
    "Origin header reaches the backend unchanged",
    h.origin === FRONT,
    h.origin,
  );
  check(
    "Cookie header reaches the backend unchanged",
    h.cookie === "__Secure-styleup.session_token=abc",
  );
  const setCookies = res.headers.getSetCookie();
  check(
    "every Set-Cookie comes back (2 sent)",
    setCookies.length === 2,
    String(setCookies.length),
  );
  check(
    "Set-Cookie attributes survive (HttpOnly, Secure, SameSite=Lax, Path=/, no Domain)",
    setCookies.every(
      (c) =>
        /HttpOnly/i.test(c) &&
        /Secure/i.test(c) &&
        /SameSite=Lax/i.test(c) &&
        /Path=\//i.test(c) &&
        !/Domain=/i.test(c),
    ),
  );
  check(
    "caller-supplied forwarding address is stripped",
    !h["x-forwarded-for"]?.includes("6.6.6.6"),
  );
  const bare = await (await call("/api/v1/probe")).json();
  check(
    "local proxy signs a missing client address",
    /^\d{13};;[0-9a-f]{64}$/.test(bare.headers["x-styleup-proxy"] ?? ""),
  );
  check(
    "signed request metadata is absent from the proxy response headers",
    !res.headers.has("x-styleup-proxy"),
  );

  const v1 = await (await call("/api/v1/users/me")).json();
  check("/api/v1/* is forwarded", v1.url === "/api/v1/users/me", v1.url);

  const other = await call("/api/health");
  check(
    "paths outside /api/auth and /api/v1 are NOT proxied (backend health is unreachable from the browser origin)",
    other.status === 404,
    String(other.status),
  );
  const traversal = await call("/api/auth/../health");
  info("path-traversal attempt status", traversal.status);
}

async function realMode() {
  const direct = await fetch(`${BACK}/api/health`);
  check(
    "backend health endpoint answers directly",
    direct.status === 200,
    String(direct.status),
  );

  for (const [path, status, code, field] of [
    ["/api/v1/glow-id/availability?handle=", 422, "VALIDATION_ERROR", "handle"],
    ["/api/v1/glow-id/availability", 422, "VALIDATION_ERROR", "handle"],
    [
      "/api/v1/glow-id/availability?handle=%20",
      422,
      "VALIDATION_ERROR",
      "handle",
    ],
    [
      "/api/v1/discovery/professionals?world=not-a-beauty-world",
      422,
      "VALIDATION_ERROR",
      "world",
    ],
    ["/api/v1/missing-endpoint", 404, "NOT_FOUND"],
    ["/api/v1/discovery/professionals/missing-endpoint", 404, "NOT_FOUND"],
    ["/api/missing-endpoint", 404, "NOT_FOUND"],
  ]) {
    const response = await call(path, { origin: null });
    const body = await response.json().catch(() => null);
    const requestId = response.headers.get("x-request-id");
    check(
      `${path} returns a JSON ${status}`,
      response.status === status &&
        response.headers.get("content-type")?.includes("application/json") &&
        response.headers.get("cache-control") === "no-store" &&
        body?.error?.code === code &&
        Boolean(requestId) &&
        body.error.requestId === requestId &&
        (!field || body.error.details?.some((detail) => detail.path === field)),
      String(response.status),
    );
  }

  const email = `proxy-${Date.now()}@example.com`;
  const password = "orbit-lantern-quartz-91";
  const signUp = await call("/api/auth/sign-up/email", {
    method: "POST",
    body: { name: "Proxy Person", email, password, accountType: "CLIENT" },
  });
  check(
    "register through the frontend origin",
    signUp.status === 200,
    String(signUp.status),
  );
  const raw = signUp.headers.getSetCookie();
  const session = raw.find((c) =>
    c.startsWith("__Secure-styleup.session_token="),
  );
  check("session cookie is set with the __Secure- prefix", Boolean(session));
  check(
    "cookie flags: HttpOnly, Secure, SameSite=Lax, Path=/, host-only",
    Boolean(session) &&
      /HttpOnly/i.test(session) &&
      /Secure/i.test(session) &&
      /SameSite=Lax/i.test(session) &&
      /Path=\//i.test(session) &&
      !/Domain=/i.test(session),
  );
  const signUpBody = await signUp.json();
  check(
    "session token is not echoed in the sign-up body",
    !("token" in signUpBody),
  );
  const cookie = cookiePairs(signUp);

  const me = await call("/api/v1/users/me", { cookie, origin: null });
  check(
    "gateway assertion stays on the internal hop",
    ![...me.headers.keys()].some((key) => key.includes("x-styleup-proxy")),
  );
  const meBody = await me.json();
  check(
    "GET /api/v1/users/me with the cookie",
    me.status === 200 &&
      meBody.data?.role === "CLIENT" &&
      /^[a-z0-9]{10}$/.test(meBody.data?.glowId ?? ""),
    String(me.status),
  );
  check(
    "/users/me exposes no internal id or password data",
    !/"id"|password|hash/i.test(JSON.stringify(meBody.data ?? {})),
  );
  check(
    "responses are not cacheable",
    /no-store/.test(me.headers.get("cache-control") ?? ""),
    me.headers.get("cache-control") ?? "",
  );
  check("a request id is returned", Boolean(me.headers.get("x-request-id")));

  const anon = await call("/api/v1/users/me", { origin: null });
  check("no cookie -> 401", anon.status === 401, String(anon.status));

  const sessionRes = await call("/api/auth/get-session", {
    cookie,
    origin: null,
  });
  const sessionBody = await sessionRes.json();
  check(
    "GET /api/auth/get-session returns the user",
    sessionRes.status === 200 && sessionBody?.user?.email === email,
  );

  // CSRF through the proxy.
  const csrfAuth = await call("/api/auth/change-password", {
    method: "POST",
    cookie,
    origin: EVIL,
    body: {
      currentPassword: password,
      newPassword: "tangerine-delta-meadow-52",
    },
  });
  check(
    "cross-site POST with the cookie is refused on /api/auth",
    csrfAuth.status === 403,
    String(csrfAuth.status),
  );
  const csrfV1 = await call("/api/v1/users/me", {
    method: "PATCH",
    cookie,
    origin: EVIL,
    body: { name: "Hacked" },
  });
  check(
    "cross-site PATCH with the cookie is refused on /api/v1",
    csrfV1.status === 403,
    String(csrfV1.status),
  );
  const noOrigin = await call("/api/v1/users/me", {
    method: "PATCH",
    cookie,
    origin: null,
    body: { name: "Hacked" },
  });
  check(
    "state-changing request with no Origin is refused",
    noOrigin.status === 403,
    String(noOrigin.status),
  );
  const sameSite = await call("/api/v1/users/me", {
    method: "PATCH",
    cookie,
    origin: FRONT,
    body: { name: "Renamed" },
  });
  const sameSiteBody = await sameSite.json();
  check(
    "same-origin PATCH passes CSRF and is judged on its merits (unverified email -> EMAIL_NOT_VERIFIED)",
    sameSite.status === 403 &&
      sameSiteBody.error?.code === "EMAIL_NOT_VERIFIED",
    `${sameSite.status} ${sameSiteBody.error?.code}`,
  );
  check(
    "no CORS headers are emitted",
    !signUp.headers.has("access-control-allow-origin") &&
      !me.headers.has("access-control-allow-origin"),
  );
  const preflight = await call("/api/v1/users/me", {
    method: "OPTIONS",
    origin: EVIL,
    headers: { "access-control-request-method": "PATCH" },
  });
  check(
    "a cross-origin preflight is not approved",
    !preflight.headers.has("access-control-allow-origin"),
    String(preflight.status),
  );

  // Redirect targets stay on our origin.
  const evilCallback = await call("/api/auth/sign-in/social", {
    method: "POST",
    body: { provider: "google", callbackURL: "https://evil.example/x" },
  });
  check(
    "off-site callbackURL is rejected (no open redirect)",
    evilCallback.status >= 400 &&
      !(evilCallback.headers.get("location") ?? "").includes("evil.example"),
    String(evilCallback.status),
  );

  // Login, then logout, then the old cookie is dead.
  const login = await call("/api/auth/sign-in/email", {
    method: "POST",
    body: { email, password },
  });
  check(
    "sign-in through the frontend origin",
    login.status === 200,
    String(login.status),
  );
  const second = cookiePairs(login);
  const logout = await call("/api/auth/sign-out", {
    method: "POST",
    cookie: second,
    body: {},
  });
  check("sign-out succeeds", logout.status === 200, String(logout.status));
  check(
    "sign-out clears the cookie",
    logout.headers
      .getSetCookie()
      .some((c) => /Max-Age=0/i.test(c) || /Expires=Thu, 01 Jan 1970/i.test(c)),
  );
  const after = await call("/api/v1/users/me", {
    cookie: second,
    origin: null,
  });
  check(
    "the signed-out cookie no longer works",
    after.status === 401,
    String(after.status),
  );
  const first = await call("/api/v1/users/me", { cookie, origin: null });
  check(
    "another session of the same user is unaffected by that sign-out",
    first.status === 200,
    String(first.status),
  );

  // Rate limiting through the proxy.
  const attempt = (headers) =>
    call("/api/auth/sign-in/email", {
      method: "POST",
      body: { email, password: "wrong-password-value-1" },
      headers,
    });
  let limited = 0;
  let retryAfter = null;
  for (let i = 0; i < 14; i += 1) {
    const r = await attempt({});
    if (r.status === 429) {
      limited += 1;
      retryAfter ??= r.headers.get("retry-after");
    }
  }
  check(
    "repeated sign-in failures are rate limited (429)",
    limited > 0,
    `${limited} of 14 limited`,
  );
  check("429 carries Retry-After", Boolean(retryAfter), String(retryAfter));

  for (const headers of [
    { "x-forwarded-for": "203.0.113.17" },
    { "x-forwarded-for": "203.0.113.17, 192.0.2.7" },
    {
      "x-vercel-forwarded-for": "203.0.113.17",
      "x-styleup-rate-ip": "203.0.113.17",
    },
  ]) {
    check(
      "untrusted client IP metadata does not change the saturated bucket",
      (await attempt(headers)).status === 429,
    );
  }

  const directApi = await fetch(`${BACK}/api/v1`, {
    headers: { "x-forwarded-for": "203.0.113.17" },
  });
  check(
    "direct product access requires a verified proxy assertion",
    directApi.status === 403,
  );
  const directAuth = await fetch(`${BACK}/api/auth/get-session`, {
    headers: { "x-styleup-rate-ip": "203.0.113.17" },
  });
  check(
    "direct authentication access requires a verified proxy assertion",
    directAuth.status === 403,
  );
  const varied = new URLSearchParams({ q: "none %&", limit: "1" });
  const search = await call("/api/v1/discovery/professionals?" + varied);
  check("signed query strings preserve URL encoding", search.status === 200);
}

if (mode === "echo") await echoMode();
else if (mode === "real") await realMode();
else {
  console.error("--mode=echo|real is required");
  process.exit(2);
}

console.log(
  failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`,
);
process.exit(failures === 0 ? 0 : 1);
