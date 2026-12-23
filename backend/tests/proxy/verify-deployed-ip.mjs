#!/usr/bin/env node
/**
 * Checks per-client rate-limit buckets on a deployed StyleUp frontend, before
 * and after enabling STYLEUP_TRUST_VERCEL_IP (docs/security.md, "Trusted client
 * IP and backend ingress"). The probe is a failed email sign-in for a random
 * example.com address: it creates no account, email, session or audit row and
 * only fills the /sign-in/email bucket (10 requests per 60 seconds).
 *
 *   node tests/proxy/verify-deployed-ip.mjs fill <frontend-origin> [holdSeconds]
 *     Network A. Fills this network's bucket, checks that forged IP headers do
 *     not open a fresh one, then keeps it full for holdSeconds (default 120) so
 *     network B can probe.
 *   node tests/proxy/verify-deployed-ip.mjs probe <frontend-origin>
 *     Network B, while A holds its bucket full. 401 = own bucket, 429 = shared.
 *   node tests/proxy/verify-deployed-ip.mjs direct <backend-origin>
 *     Unsigned requests straight to the backend must be refused.
 *
 * While the switch is off every visitor shares one bucket, so `fill` also
 * blocks everyone's email sign-in until 60 seconds after it stops.
 */
import { randomBytes, randomInt } from "node:crypto";

const [mode, rawOrigin, holdArg] = process.argv.slice(2);
if (!["fill", "probe", "direct"].includes(mode) || !rawOrigin) {
  console.error(
    "Usage: verify-deployed-ip.mjs <fill|probe|direct> <https-origin> [holdSeconds]",
  );
  process.exit(2);
}
const origin = new URL(rawOrigin).origin;
if (!origin.startsWith("https://")) {
  console.error("Use the deployed HTTPS origin.");
  process.exit(2);
}

let failures = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  [${detail}]` : ""}`,
  );
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const randomIp = () =>
  `203.0.113.${randomInt(1, 255)}`; /* TEST-NET-3, never a real client */

async function signIn(extraHeaders = {}) {
  const response = await fetch(`${origin}/api/auth/sign-in/email`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      ...extraHeaders,
    },
    body: JSON.stringify({
      email: `ip-probe-${randomBytes(6).toString("hex")}@example.com`,
      password: randomBytes(12).toString("hex"),
    }),
    redirect: "manual",
  });
  await response.arrayBuffer();
  return response.status;
}

/** Sends failed sign-ins until the bucket answers 429; returns how many passed. */
async function fillBucket() {
  for (let sent = 0; sent < 15; sent += 1) {
    const status = await signIn();
    if (status === 429) return sent;
    if (status !== 401) throw new Error(`Unexpected sign-in status ${status}`);
  }
  throw new Error("The bucket never filled; is the limit scaled up?");
}

async function fill() {
  const hold = Number(holdArg ?? 120);
  const accepted = await fillBucket();
  check(
    "this network's sign-in bucket fills",
    true,
    accepted === 0
      ? "it was already full: another network shares it, or a recent run"
      : `${accepted} accepted before 429`,
  );

  const forged = [
    { "x-forwarded-for": randomIp() },
    { "x-vercel-forwarded-for": randomIp() },
    { "x-vercel-forwarded-for": `${randomIp()}, ${randomIp()}` },
    { "x-real-ip": randomIp() },
    { forwarded: `for=${randomIp()}` },
    { "cf-connecting-ip": randomIp() },
    { "true-client-ip": randomIp() },
    { "x-styleup-rate-ip": randomIp() },
    { "x-styleup-proxy": `${Date.now()};${randomIp()};${"0".repeat(64)}` },
    {
      "x-forwarded-for": randomIp(),
      "x-vercel-forwarded-for": randomIp(),
      "x-real-ip": randomIp(),
    },
  ];
  for (const headers of forged) {
    const status = await signIn(headers);
    check(
      `forged ${Object.keys(headers).join(" + ")} stays in the full bucket`,
      status === 429,
      String(status),
    );
  }

  console.log(
    `\nHolding this network's bucket full for ${hold}s. Probe from network B now.`,
  );
  const end = Date.now() + hold * 1000;
  while (Date.now() < end) {
    if ((await signIn()) !== 429) await fillBucket();
    await sleep(5000);
  }
  console.log(
    "Stopped. The bucket empties 60 seconds after its last accepted request.",
  );
}

async function probe() {
  const status = await signIn();
  if (status === 401)
    console.log("OWN BUCKET  401: this network is not throttled by network A.");
  else if (status === 429)
    console.log("SHARED      429: this network shares network A's bucket.");
  else console.log(`UNEXPECTED  ${status}`);
}

async function direct() {
  const get = async (path, headers = {}) => {
    const response = await fetch(`${origin}${path}`, {
      headers,
      redirect: "manual",
    });
    await response.arrayBuffer();
    return response.status;
  };
  check(
    "backend liveness answers directly",
    (await get("/api/health")) === 200,
  );
  check(
    "unsigned product request is refused",
    (await get("/api/v1/worlds")) === 403,
  );
  check(
    "unsigned auth request is refused",
    (await get("/api/auth/get-session")) === 403,
  );
  check(
    "forged assertion and rate-limit IP are refused",
    (await get("/api/v1/worlds", {
      "x-styleup-proxy": `${Date.now()};${randomIp()};${"0".repeat(64)}`,
      "x-styleup-rate-ip": randomIp(),
    })) === 403,
  );
}

try {
  await { fill, probe, direct }[mode]();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
process.exit(failures ? 1 : 0);
