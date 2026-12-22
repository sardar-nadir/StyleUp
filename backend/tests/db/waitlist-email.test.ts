import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { GET as adminList } from "@/app/api/v1/admin/waitlist/route";
import { POST as joinEmail } from "@/app/api/v1/worlds/[slug]/waitlist/email/route";

import { api, json, markVerified, register } from "./app";
import {
  closePool,
  dbEnabled,
  getPool,
  insertWorld,
  resetData,
} from "./helpers";

const submit = (email: string, slug = "makeup") =>
  api(joinEmail, "POST", `/api/v1/worlds/${slug}/waitlist/email`, {
    params: { slug },
    body: { email },
  });

describe.skipIf(!dbEnabled)("email-only World waitlists", () => {
  beforeEach(async () => {
    await resetData();
    await insertWorld("makeup", false);
    await insertWorld("nails", false);
    await insertWorld("hair");
    await getPool().query(
      "UPDATE beauty_worlds SET waitlist_enabled = false WHERE slug = 'hair'",
    );
  });
  afterAll(closePool);

  it("stores normalized guest addresses once per World under concurrent submissions", async () => {
    const responses = await Promise.all([
      submit("  Hello@Example.com "),
      submit("hello@example.com"),
    ]);
    for (const response of responses) {
      expect(response.status).toBe(200);
      expect(await json(response)).toEqual({ data: { joined: true } });
    }
    expect((await submit("hello@example.com", "nails")).status).toBe(200);
    const { rows } = await getPool().query(
      "SELECT email FROM world_waitlist_emails",
    );
    expect(rows).toEqual([
      { email: "hello@example.com" },
      { email: "hello@example.com" },
    ]);
    expect((await getPool().query("SELECT 1 FROM users")).rowCount).toBe(0);
  });

  it("rejects invalid addresses, closed Worlds and cross-origin writes", async () => {
    expect((await submit("invalid")).status).toBe(422);
    expect((await submit("hello@example.com", "hair")).status).toBe(409);
    const crossOrigin = await api(
      joinEmail,
      "POST",
      "/api/v1/worlds/makeup/waitlist/email",
      {
        params: { slug: "makeup" },
        body: { email: "hello@example.com" },
        origin: "https://example.net",
      },
    );
    expect(crossOrigin.status).toBe(403);
    expect(
      (await getPool().query("SELECT 1 FROM world_waitlist_emails")).rowCount,
    ).toBe(0);
  });

  it("lists addresses only for verified admins and continues across pages", async () => {
    await submit("first@example.com");
    await submit("second@example.com", "nails");
    const list = (cookie?: string, cursor = "") =>
      api(
        adminList,
        "GET",
        `/api/v1/admin/waitlist?limit=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
        { cookie, origin: null },
      );
    expect((await list()).status).toBe(401);
    const ordinary = await register();
    await markVerified(ordinary.email);
    expect((await list(ordinary.cookie)).status).toBe(403);
    const admin = await register();
    await getPool().query("UPDATE users SET role = 'ADMIN' WHERE email = $1", [
      admin.email,
    ]);
    expect((await list(admin.cookie)).status).toBe(403);
    await markVerified(admin.email);
    const first = await list(admin.cookie);
    expect(first.status).toBe(200);
    expect(first.headers.get("cache-control")).toBe("no-store");
    const page = await json(first);
    expect(page.meta.nextCursor).toBeTruthy();
    const next = await json(await list(admin.cookie, page.meta.nextCursor));
    expect(
      [...page.data, ...next.data]
        .map(({ email }: { email: string }) => email)
        .sort(),
    ).toEqual(["first@example.com", "second@example.com"]);
    expect(next.meta.nextCursor).toBeNull();
  });
});
