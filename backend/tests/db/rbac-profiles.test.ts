import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  api,
  auth,
  json,
  login,
  mailbox,
  markVerified,
  PASSWORD,
  register,
} from "./app";
import {
  closePool,
  dbEnabled,
  getPool,
  insertLocation,
  insertService,
  insertWorld,
  resetData,
} from "./helpers";

type Handlers = {
  GET?: Parameters<typeof api>[0];
  PATCH?: Parameters<typeof api>[0];
};

const routes = {
  me: () => import("@/app/api/v1/users/me/route"),
  onboarding: () => import("@/app/api/v1/users/me/onboarding/route"),
  glowMe: () => import("@/app/api/v1/glow-id/me/route"),
  glowPublic: () => import("@/app/api/v1/glow-id/[identifier]/route"),
  client: () => import("@/app/api/v1/clients/me/route"),
  pro: () => import("@/app/api/v1/professionals/me/route"),
  proPublic: () => import("@/app/api/v1/professionals/[identifier]/route"),
};

async function actor(
  type: "CLIENT" | "PROFESSIONAL" | "ADMIN",
  verified = true,
) {
  const reg = await register(type === "ADMIN" ? "CLIENT" : type);
  if (verified) await markVerified(reg.email);
  if (type === "ADMIN") {
    await getPool().query(`UPDATE users SET role = 'ADMIN' WHERE email = $1`, [
      reg.email,
    ]);
  }
  const { rows } = await getPool().query(
    `SELECT g.glow_id FROM glow_ids g JOIN users u ON u.id = g.user_id WHERE u.email = $1`,
    [reg.email],
  );
  return { ...reg, glowId: rows[0]?.glow_id as string | undefined };
}

const get = async (
  loader: keyof typeof routes,
  path: string,
  cookie?: string,
  params?: Record<string, string>,
) => {
  const route = (await routes[loader]()) as unknown as Handlers;
  return api(route.GET!, "GET", path, { cookie, origin: null, params });
};
const patch = async (
  loader: keyof typeof routes,
  path: string,
  body: unknown,
  cookie?: string,
) => {
  const route = (await routes[loader]()) as unknown as Handlers;
  return api(route.PATCH!, "PATCH", path, { cookie, body });
};

describe.skipIf(!dbEnabled)("authorization (RBAC)", () => {
  beforeEach(async () => {
    await resetData();
    mailbox.clear();
  });
  afterAll(closePool);

  it("lets guests read public endpoints and rejects them from every protected one", async () => {
    expect(
      (
        await get("glowPublic", "/api/v1/glow-id/abcdefghjk", undefined, {
          identifier: "abcdefghjk",
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await get("proPublic", "/api/v1/professionals/abcdefghjk", undefined, {
          identifier: "abcdefghjk",
        })
      ).status,
    ).toBe(404);

    for (const [loader, path] of [
      ["me", "/api/v1/users/me"],
      ["glowMe", "/api/v1/glow-id/me"],
      ["client", "/api/v1/clients/me"],
      ["pro", "/api/v1/professionals/me"],
    ] as const) {
      const res = await get(loader, path);
      expect(res.status, path).toBe(401);
      expect((await json(res)).error.code).toBe("UNAUTHORIZED");
    }
    for (const [loader, path] of [
      ["me", "/api/v1/users/me"],
      ["client", "/api/v1/clients/me"],
      ["pro", "/api/v1/professionals/me"],
    ] as const) {
      expect((await patch(loader, path, { name: "x" })).status, path).toBe(401);
    }
    const onboarding = await routes.onboarding();
    expect(
      (
        await api(onboarding.POST, "POST", "/api/v1/users/me/onboarding", {
          body: { accountType: "CLIENT" },
        })
      ).status,
    ).toBe(401);
  });

  it("gives a Client their own endpoints and denies Professional and Admin ones", async () => {
    const c = await actor("CLIENT");
    const me = await json(await get("me", "/api/v1/users/me", c.cookie));
    expect(me.data).toMatchObject({
      role: "CLIENT",
      status: "active",
      emailVerified: true,
    });
    expect(me.data.glowId).toBe(c.glowId);
    expect(me.data.shareUrl).toBe(`http://localhost:3000/glowid/${c.glowId}`);
    expect(me.data).not.toHaveProperty("id");
    expect(me.data.onboarding.accountTypeRequired).toBe(false);

    expect((await get("client", "/api/v1/clients/me", c.cookie)).status).toBe(
      200,
    );
    expect((await get("glowMe", "/api/v1/glow-id/me", c.cookie)).status).toBe(
      200,
    );
    for (const [loader, path] of [
      ["pro", "/api/v1/professionals/me"],
    ] as const) {
      const res = await get(loader, path, c.cookie);
      expect(res.status).toBe(403);
      expect((await json(res)).error.code).toBe("FORBIDDEN");
    }
    expect(
      (await patch("pro", "/api/v1/professionals/me", { bio: "x" }, c.cookie))
        .status,
    ).toBe(403);
  });

  it("gives a Professional their own endpoints and denies Client and Admin ones", async () => {
    const p = await actor("PROFESSIONAL");
    expect(
      (await get("pro", "/api/v1/professionals/me", p.cookie)).status,
    ).toBe(200);
    expect((await get("glowMe", "/api/v1/glow-id/me", p.cookie)).status).toBe(
      200,
    );
    expect((await get("client", "/api/v1/clients/me", p.cookie)).status).toBe(
      403,
    );
    expect(
      (await patch("client", "/api/v1/clients/me", { bio: "x" }, p.cookie))
        .status,
    ).toBe(403);
  });

  it("gives an Admin no Client or Professional access, and no public identity", async () => {
    const a = await actor("ADMIN");
    const me = await json(await get("me", "/api/v1/users/me", a.cookie));
    expect(me.data).toMatchObject({ role: "ADMIN", glowId: null });
    expect(me.data.onboarding.accountTypeRequired).toBe(false);
    for (const [loader, path] of [
      ["client", "/api/v1/clients/me"],
      ["pro", "/api/v1/professionals/me"],
      ["glowMe", "/api/v1/glow-id/me"],
    ] as const) {
      expect((await get(loader, path, a.cookie)).status, path).toBe(403);
    }
    const onboarding = await routes.onboarding();
    expect(
      (
        await api(onboarding.POST, "POST", "/api/v1/users/me/onboarding", {
          cookie: a.cookie,
          body: { accountType: "CLIENT" },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await getPool().query(`SELECT role FROM users WHERE email = $1`, [
          a.email,
        ])
      ).rows[0].role,
    ).toBe("ADMIN");
  });

  it("derives identity from the session: one user's edit never touches another's", async () => {
    const a = await actor("CLIENT");
    const b = await actor("CLIENT");
    await patch(
      "client",
      "/api/v1/clients/me",
      { bio: "A's bio", city: "Leeds" },
      a.cookie,
    );
    const bView = await json(
      await get("client", "/api/v1/clients/me", b.cookie),
    );
    expect(bView.data.bio).toBeNull();
    expect(bView.data.glowId).toBe(b.glowId);
  });

  describe("mass assignment and privilege escalation", () => {
    it.each([
      ["role", { role: "ADMIN" }],
      ["status", { status: "disabled" }],
      ["email", { email: "new@example.com" }],
      ["emailVerified", { emailVerified: true }],
      ["id", { id: "00000000-0000-4000-8000-000000000001" }],
    ])("PATCH /users/me rejects %s", async (_n, extra) => {
      const c = await actor("CLIENT");
      const res = await patch(
        "me",
        "/api/v1/users/me",
        { name: "New Name", ...extra },
        c.cookie,
      );
      expect(res.status).toBe(422);
      const { rows } = await getPool().query(
        `SELECT name, role, status, email_verified FROM users WHERE email = $1`,
        [c.email],
      );
      expect(rows[0]).toMatchObject({
        name: "Test Person",
        role: "CLIENT",
        status: "active",
        email_verified: true,
      });
    });

    it.each([
      ["userId", { userId: "00000000-0000-4000-8000-000000000001" }],
      ["glowId", { glowId: "hijacked123" }],
      ["role", { role: "ADMIN" }],
      [
        "avatarMediaId",
        { avatarMediaId: "00000000-0000-4000-8000-000000000001" },
      ],
    ])("PATCH /clients/me rejects %s", async (_n, extra) => {
      const c = await actor("CLIENT");
      expect(
        (
          await patch(
            "client",
            "/api/v1/clients/me",
            { bio: "ok", ...extra },
            c.cookie,
          )
        ).status,
      ).toBe(422);
    });

    it.each([
      ["slug", { slug: "taken-handle" }],
      ["glowId", { glowId: "hijacked123" }],
      ["userId", { userId: "00000000-0000-4000-8000-000000000001" }],
      ["role", { role: "ADMIN" }],
    ])("PATCH /professionals/me rejects %s", async (_n, extra) => {
      const p = await actor("PROFESSIONAL");
      expect(
        (
          await patch(
            "pro",
            "/api/v1/professionals/me",
            { bio: "ok", ...extra },
            p.cookie,
          )
        ).status,
      ).toBe(422);
    });

    it("cannot change role or status through Better Auth's own update-user", async () => {
      const c = await actor("CLIENT");
      for (const body of [
        { role: "ADMIN" },
        { status: "disabled" },
        { emailVerified: false },
      ]) {
        await auth("POST", "/update-user", { cookie: c.cookie, body });
      }
      const { rows } = await getPool().query(
        `SELECT role, status, email_verified FROM users WHERE email = $1`,
        [c.email],
      );
      expect(rows[0]).toMatchObject({
        role: "CLIENT",
        status: "active",
        email_verified: true,
      });
    });

    it("keeps Better Auth's delete-user and change-email switched off", async () => {
      const c = await actor("CLIENT");
      const del = await auth("POST", "/delete-user", {
        cookie: c.cookie,
        body: { password: PASSWORD },
      });
      expect(del.status).toBeGreaterThanOrEqual(400);
      const change = await auth("POST", "/change-email", {
        cookie: c.cookie,
        body: { newEmail: "taken-over@example.com" },
      });
      expect(change.status).toBeGreaterThanOrEqual(400);
      const { rows } = await getPool().query(
        `SELECT email, status FROM users WHERE email = $1`,
        [c.email],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].status).toBe("active");
      expect(
        (
          await getPool().query(
            `SELECT 1 FROM users WHERE email = 'taken-over@example.com'`,
          )
        ).rowCount,
      ).toBe(0);
    });

    it("offers no endpoint that changes role: onboarding refuses password accounts", async () => {
      const c = await actor("CLIENT");
      const onboarding = await routes.onboarding();
      const res = await api(
        onboarding.POST,
        "POST",
        "/api/v1/users/me/onboarding",
        {
          cookie: c.cookie,
          body: { accountType: "PROFESSIONAL" },
        },
      );
      expect(res.status).toBe(409);
      expect((await json(res)).error.code).toBe("ALREADY_ONBOARDED");
      expect(
        (
          await getPool().query(`SELECT role FROM users WHERE email = $1`, [
            c.email,
          ])
        ).rows[0].role,
      ).toBe("CLIENT");
    });
  });
});

describe.skipIf(!dbEnabled)("profile validation", () => {
  beforeEach(resetData);
  afterAll(closePool);

  it.each([
    ["an empty body", {}],
    ["a too-long bio", { bio: "x".repeat(501) }],
    ["an empty display name", { displayName: "  " }],
    ["control characters", { displayName: "Bad\u0007Name" }],
    ["a non-boolean flag", { isPublic: "yes" }],
  ])("rejects %s for a Client", async (_n, body) => {
    const c = await actor("CLIENT");
    expect(
      (await patch("client", "/api/v1/clients/me", body, c.cookie)).status,
    ).toBe(422);
  });

  it.each([
    ["an http website", { websiteUrl: "http://example.com" }],
    ["a javascript URL", { websiteUrl: "javascript:alert(1)" }],
    ["a URL with credentials", { websiteUrl: "https://user:pw@example.com" }],
    ["an unknown time zone", { timezone: "Mars/Olympus" }],
    ["a long business name", { businessName: "x".repeat(121) }],
  ])("rejects %s for a Professional", async (_n, body) => {
    const p = await actor("PROFESSIONAL");
    expect(
      (await patch("pro", "/api/v1/professionals/me", body, p.cookie)).status,
    ).toBe(422);
  });

  it("normalises input: trims, nulls empty text, canonicalises the time zone", async () => {
    const p = await actor("PROFESSIONAL");
    const res = await patch(
      "pro",
      "/api/v1/professionals/me",
      {
        displayName: "  Sam Barber  ",
        bio: "  ",
        businessName: "",
        websiteUrl: "https://example.com/",
        timezone: "europe/london",
      },
      p.cookie,
    );
    expect(res.status).toBe(200);
    expect((await json(res)).data).toMatchObject({
      displayName: "Sam Barber",
      bio: null,
      businessName: null,
      websiteUrl: "https://example.com/",
      timezone: "Europe/London",
    });
  });

  it("requires JSON and bounds the body size", async () => {
    const c = await actor("CLIENT");
    const route = await routes.client();
    const wrongType = await api(route.PATCH, "PATCH", "/api/v1/clients/me", {
      cookie: c.cookie,
      headers: { "content-type": "text/plain" },
    });
    expect(wrongType.status).toBe(415);
    const huge = await patch(
      "client",
      "/api/v1/clients/me",
      { bio: "x".repeat(200_000) },
      c.cookie,
    );
    expect(huge.status).toBe(413);
  });
});

describe.skipIf(!dbEnabled)("public profiles and GlowID", () => {
  beforeEach(resetData);
  afterAll(closePool);

  const publicGlow = (id: string) =>
    get("glowPublic", `/api/v1/glow-id/${id}`, undefined, { identifier: id });
  const publicPro = (id: string) =>
    get("proPublic", `/api/v1/professionals/${id}`, undefined, {
      identifier: id,
    });

  it("keeps a Client private until they opt in, then exposes only the allowlist", async () => {
    const c = await actor("CLIENT");
    await patch(
      "client",
      "/api/v1/clients/me",
      { displayName: "Alex", bio: "Fade fan", city: "Leeds" },
      c.cookie,
    );

    const hidden = await publicGlow(c.glowId!);
    const unknown = await publicGlow("zzzzzzzzzz");
    expect(hidden.status).toBe(404);
    const strip = async (r: Response) => {
      const { error } = await r.json();
      return { ...error, requestId: undefined };
    };
    expect(await strip(hidden)).toEqual(await strip(unknown));

    await patch("client", "/api/v1/clients/me", { isPublic: true }, c.cookie);
    const res = await publicGlow(c.glowId!.toUpperCase());
    expect(res.status).toBe(200);
    const { data } = await json(res);
    expect(Object.keys(data).sort()).toEqual([
      "bio",
      "city",
      "displayName",
      "glowId",
      "shareUrl",
      "type",
    ]);
    expect(data).toMatchObject({
      type: "CLIENT",
      glowId: c.glowId,
      displayName: "Alex",
      shareUrl: `http://localhost:3000/glowid/${c.glowId}`,
    });
    const text = JSON.stringify(data);
    expect(text).not.toContain(c.email);
    expect(text).not.toMatch(/user_?id|password|session|history/i);
  });

  it("hides a public Client again when their account is disabled", async () => {
    const c = await actor("CLIENT");
    await patch("client", "/api/v1/clients/me", { isPublic: true }, c.cookie);
    expect((await publicGlow(c.glowId!)).status).toBe(200);
    await getPool().query(
      `UPDATE users SET status = 'disabled', disabled_at = now() WHERE email = $1`,
      [c.email],
    );
    expect((await publicGlow(c.glowId!)).status).toBe(404);
  });

  it("saves a client's onboarding photo and worlds, refusing anyone else's photo", async () => {
    await insertWorld("hair");
    await insertWorld("skin");
    const c = await actor("CLIENT");
    const other = await actor("CLIENT");
    const photo = async (email: string, purpose: string) => {
      const { rows } = await getPool().query<{ id: string }>(
        `INSERT INTO media_assets (owner_id, storage_key, mime_type, size_bytes, status, verified_at,
                                   purpose, visibility, upload_expires_at, staging_bytes, reserved_bytes)
         SELECT id, 'media/verified/' || gen_random_uuid() || '.jpg', 'image/jpeg', 10, 'verified', now(),
                $2, 'private', now(), 0, 10
         FROM users WHERE email = $1 RETURNING id`,
        [email, purpose],
      );
      return rows[0]!.id;
    };
    const mine = await photo(c.email, "profile_photo");
    const theirs = await photo(other.email, "profile_photo");
    const reference = await photo(c.email, "appointment_reference");

    for (const avatarMediaId of [theirs, reference]) {
      const refused = await patch(
        "client",
        "/api/v1/clients/me",
        { avatarMediaId },
        c.cookie,
      );
      expect(refused.status).toBe(422);
    }
    const unknownWorld = await patch(
      "client",
      "/api/v1/clients/me",
      { worlds: ["hair", "nowhere"] },
      c.cookie,
    );
    expect(unknownWorld.status).toBe(422);

    const saved = await patch(
      "client",
      "/api/v1/clients/me",
      { avatarMediaId: mine, worlds: ["skin", "hair"], city: "Harlem" },
      c.cookie,
    );
    expect(saved.status).toBe(200);
    const { data } = await json(saved);
    expect(data).toMatchObject({
      city: "Harlem",
      avatar: { mediaId: mine, accessUrl: `/api/v1/media/${mine}` },
    });
    expect([...data.worlds].sort()).toEqual(["hair", "skin"]);

    const cleared = await json(
      await patch(
        "client",
        "/api/v1/clients/me",
        { avatarMediaId: null, worlds: [] },
        c.cookie,
      ),
    );
    expect(cleared.data).toMatchObject({ avatar: null, worlds: [] });
  });

  it("retires replaced and removed photos and keeps worlds across sessions", async () => {
    await insertWorld("hair");
    await insertWorld("nails");
    const c = await actor("CLIENT");
    const other = await actor("CLIENT");
    const photo = async (email: string) => {
      const { rows } = await getPool().query<{ id: string }>(
        `INSERT INTO media_assets (owner_id, storage_key, mime_type, size_bytes, status, verified_at,
                                   purpose, visibility, upload_expires_at, staging_bytes, reserved_bytes)
         SELECT id, 'media/verified/' || gen_random_uuid() || '.jpg', 'image/jpeg', 10, 'verified', now(),
                'profile_photo', 'private', now(), 0, 10
         FROM users WHERE email = $1 RETURNING id`,
        [email],
      );
      return rows[0]!.id;
    };
    const status = async (id: string) =>
      (
        await getPool().query<{ status: string; due: boolean }>(
          `SELECT status, cleanup_after <= now() AS due FROM media_assets WHERE id = $1`,
          [id],
        )
      ).rows[0];
    const first = await photo(c.email);
    const second = await photo(c.email);
    const theirs = await photo(other.email);
    const save = (body: Record<string, unknown>) =>
      patch("client", "/api/v1/clients/me", body, c.cookie);

    expect(
      (await save({ avatarMediaId: first, worlds: ["nails", "hair"] })).status,
    ).toBe(200);
    // Saving the same photo again keeps it.
    expect((await save({ avatarMediaId: first })).status).toBe(200);
    expect(await status(first)).toMatchObject({ status: "verified" });

    // Replacing retires the old photo for the cleanup worker.
    const replaced = await json(await save({ avatarMediaId: second }));
    expect(replaced.data.avatar).toMatchObject({ mediaId: second });
    expect(await status(first)).toEqual({ status: "deleted", due: true });
    // The retired photo cannot be set again.
    expect((await save({ avatarMediaId: first })).status).toBe(422);

    // A city-only edit leaves the photo alone.
    expect((await save({ city: "Astoria" })).status).toBe(200);
    expect(await status(second)).toMatchObject({ status: "verified" });

    // A fresh session reads the same worlds and photo.
    const again = await login(c.email);
    const reread = await json(
      await get("client", "/api/v1/clients/me", again.cookie),
    );
    expect(reread.data).toMatchObject({
      avatar: { mediaId: second },
      worlds: ["hair", "nails"],
    });

    // Removing the photo retires it too; another client's photo is untouched.
    expect((await save({ avatarMediaId: null })).status).toBe(200);
    expect(await status(second)).toEqual({ status: "deleted", due: true });
    expect(await status(theirs)).toMatchObject({ status: "verified" });

    // A photo deleted after it was set is no longer shown.
    const third = await photo(c.email);
    expect((await save({ avatarMediaId: third })).status).toBe(200);
    await getPool().query(
      `UPDATE media_assets SET status = 'deleted', deleted_at = now() WHERE id = $1`,
      [third],
    );
    const hidden = await json(
      await get("client", "/api/v1/clients/me", c.cookie),
    );
    expect(hidden.data.avatar).toBeNull();
  });

  it("returns an empty private history for a client without completed appointments", async () => {
    const c = await actor("CLIENT");
    const { data } = await json(
      await get("client", "/api/v1/clients/me", c.cookie),
    );
    expect(data.history).toEqual({ available: true, items: [] });
  });

  it("gates publishing a Professional on a verified email and real profile content", async () => {
    const p = await actor("PROFESSIONAL", false);
    // Unverified: blocked as sensitive.
    expect(
      (
        await patch(
          "pro",
          "/api/v1/professionals/me",
          { isPublic: true },
          p.cookie,
        )
      ).status,
    ).toBe(403);

    await markVerified(p.email);
    const incomplete = await patch(
      "pro",
      "/api/v1/professionals/me",
      { isPublic: true },
      p.cookie,
    );
    expect(incomplete.status).toBe(422);
    const body = await json(incomplete);
    expect(body.error.code).toBe("PROFILE_INCOMPLETE");
    expect(body.error.details.map((d: { path: string }) => d.path)).toEqual([
      "profile_basics",
    ]);
    expect((await publicPro(p.glowId!)).status).toBe(404);

    const published = await patch(
      "pro",
      "/api/v1/professionals/me",
      { bio: "Barber in Leeds", isPublic: true },
      p.cookie,
    );
    expect(published.status).toBe(200);
    expect((await json(published)).data.isPublic).toBe(true);
  });

  it("serves a published Professional by GlowID or slug with an allowlist only", async () => {
    const p = await actor("PROFESSIONAL");
    await patch(
      "pro",
      "/api/v1/professionals/me",
      { bio: "Barber", businessName: "Sharp Cuts", isPublic: true },
      p.cookie,
    );

    for (const id of [p.glowId!, p.glowId!.toUpperCase()]) {
      const res = await publicPro(id);
      expect(res.status).toBe(200);
      const { data } = await json(res);
      expect(Object.keys(data).sort()).toEqual([
        "avatar",
        "bio",
        "booking",
        "businessName",
        "displayName",
        "glowId",
        "locations",
        "portfolio",
        "services",
        "shareUrl",
        "slug",
        "slugUrl",
        "timezone",
        "type",
        "websiteUrl",
        "worlds",
      ]);
      expect(data.shareUrl).toBe(`http://localhost:3000/glowid/${p.glowId}`);
      expect(data.slugUrl).toBe(`http://localhost:3000/p/${data.slug}`);
      expect(JSON.stringify(data)).not.toContain(p.email);
    }
    // The same profile through the GlowID endpoint.
    const viaGlow = await json(await publicGlow(p.glowId!));
    expect(viaGlow.data.type).toBe("PROFESSIONAL");
    expect(viaGlow.data.displayName).toBe("Test Person");
  });

  it("unpublishes on request, on disabling, and refuses to stay published without a bio", async () => {
    const p = await actor("PROFESSIONAL");
    await patch(
      "pro",
      "/api/v1/professionals/me",
      { bio: "Barber", isPublic: true },
      p.cookie,
    );

    const clearBio = await patch(
      "pro",
      "/api/v1/professionals/me",
      { bio: "" },
      p.cookie,
    );
    expect(clearBio.status).toBe(422);

    await patch(
      "pro",
      "/api/v1/professionals/me",
      { isPublic: false },
      p.cookie,
    );
    expect((await publicPro(p.glowId!)).status).toBe(404);

    await patch(
      "pro",
      "/api/v1/professionals/me",
      { isPublic: true },
      p.cookie,
    );
    expect((await publicPro(p.glowId!)).status).toBe(200);
    await getPool().query(
      `UPDATE users SET status = 'disabled', disabled_at = now() WHERE email = $1`,
      [p.email],
    );
    expect((await publicPro(p.glowId!)).status).toBe(404);
    expect((await publicGlow(p.glowId!)).status).toBe(404);
  });

  it("does not expose a Client through the professionals endpoint", async () => {
    const c = await actor("CLIENT");
    await patch("client", "/api/v1/clients/me", { isPublic: true }, c.cookie);
    expect((await publicPro(c.glowId!)).status).toBe(404);
  });

  it("rejects malformed identifiers before touching the database", async () => {
    for (const id of ["a", "has space", "semi;colon", "x".repeat(41), "%00"]) {
      expect((await publicGlow(id)).status, id).toBe(422);
    }
  });

  it("derives Professional onboarding from real rows", async () => {
    const p = await actor("PROFESSIONAL");
    const steps = async () =>
      Object.fromEntries(
        (
          await json(await get("pro", "/api/v1/professionals/me", p.cookie))
        ).data.onboarding.steps.map((s: { key: string; done: boolean }) => [
          s.key,
          s.done,
        ]),
      );
    expect(await steps()).toEqual({
      profile_basics: false,
      email_verified: true,
      world_joined: false,
      service_added: false,
      location_added: false,
      working_hours_set: false,
      published: false,
    });

    const { rows } = await getPool().query(
      `SELECT pp.id FROM professional_profiles pp JOIN users u ON u.id = pp.user_id WHERE u.email = $1`,
      [p.email],
    );
    const proId = rows[0].id as string;
    const world = await insertWorld();
    await getPool().query(`INSERT INTO professional_worlds VALUES ($1, $2)`, [
      proId,
      world,
    ]);
    await insertService(proId, world);
    const location = await insertLocation(proId);
    await getPool().query(
      `INSERT INTO working_hours (professional_id, location_id, day_of_week, start_time, end_time) VALUES ($1,$2,1,'09:00','17:00')`,
      [proId, location],
    );
    await patch("pro", "/api/v1/professionals/me", { bio: "Barber" }, p.cookie);

    expect(await steps()).toEqual({
      profile_basics: true,
      email_verified: true,
      world_joined: true,
      service_added: true,
      location_added: true,
      working_hours_set: true,
      published: false,
    });
    const { data } = await json(
      await get("pro", "/api/v1/professionals/me", p.cookie),
    );
    expect(data.onboarding.canPublish).toBe(true);
  });

  it("keeps the GlowID stable across profile edits and reads", async () => {
    const c = await actor("CLIENT");
    const first = (
      await json(await get("glowMe", "/api/v1/glow-id/me", c.cookie))
    ).data;
    await patch(
      "client",
      "/api/v1/clients/me",
      { displayName: "Renamed", isPublic: true },
      c.cookie,
    );
    await patch("me", "/api/v1/users/me", { name: "Also Renamed" }, c.cookie);
    const second = (
      await json(await get("glowMe", "/api/v1/glow-id/me", c.cookie))
    ).data;
    expect(second).toEqual(first);
    expect(first.glowId).toBe(c.glowId);
    expect(first.shareUrl).toBe(`http://localhost:3000/glowid/${c.glowId}`);
  });
});
