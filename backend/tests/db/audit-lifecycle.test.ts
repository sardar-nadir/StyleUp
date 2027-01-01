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
  insertUser,
  resetData,
} from "./helpers";

import {
  disableAccount,
  reactivateAccount,
} from "@/modules/auth/account-lifecycle.service";
import type { AuthUser } from "@/modules/auth/authorization";

const NEW_PASSWORD = "tangerine-delta-meadow-52";
const tokenOf = (link: string) => new URL(link).searchParams.get("token")!;
const authPath = (link: string) => {
  const url = new URL(link);
  return url.pathname.replace(/^\/api\/auth/, "") + url.search;
};

const q = async <T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
) => (await getPool().query(sql, params)).rows as T[];
const audit = (action: string) =>
  q(`SELECT * FROM audit_logs WHERE action = $1 ORDER BY created_at`, [action]);
const userId = async (email: string) =>
  (
    await q<{ id: string }>(`SELECT id FROM users WHERE email = $1`, [email])
  )[0]!.id;

async function adminActor(): Promise<AuthUser> {
  return { id: await insertUser("ADMIN"), role: "ADMIN", emailVerified: true };
}

describe.skipIf(!dbEnabled)("audit trail", () => {
  beforeEach(async () => {
    await resetData();
    mailbox.clear();
  });
  afterAll(closePool);

  it("records registration, sign-in, verification, password change, reset and revocation", async () => {
    const { email, cookie } = await register("PROFESSIONAL");
    const id = await userId(email);

    const registered = await audit("account.registered");
    expect(registered).toHaveLength(1);
    expect(registered[0]).toMatchObject({
      actor_user_id: id,
      actor_role: "PROFESSIONAL",
      resource_type: "user",
      resource_id: id,
      metadata: { method: "email" },
    });
    expect(registered[0]?.request_id).toMatch(/^[A-Za-z0-9_-]{8,128}$/);

    // sign-in (sign-up already created one session)
    const { cookie: second } = await login(email);
    expect((await audit("auth.signed_in")).length).toBeGreaterThanOrEqual(2);

    // email verification
    await auth("GET", authPath(mailbox.lastLink(email)!), { origin: null });
    expect(await audit("auth.email_verified")).toHaveLength(1);

    // password change
    const change = await auth("POST", "/change-password", {
      cookie: second,
      body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
    });
    expect(change.status).toBe(200);
    expect(await audit("auth.password_changed")).toHaveLength(1);

    // session revocation
    const fresh = await login(email, NEW_PASSWORD);
    await auth("POST", "/revoke-other-sessions", {
      cookie: fresh.cookie,
      body: {},
    });
    const revoked = await audit("session.revoked");
    expect(revoked).toHaveLength(1);
    expect(revoked[0]?.metadata).toEqual({ scope: "revoke-other-sessions" });

    // password reset
    mailbox.clear();
    await auth("POST", "/request-password-reset", { body: { email } });
    const link = mailbox.lastLink(email)!;
    const reset = await auth("POST", "/reset-password", {
      body: { token: tokenOf(link), newPassword: "walnut-harbor-violet-73" },
    });
    expect(reset.status).toBe(200);
    expect(await audit("auth.password_reset")).toHaveLength(1);
    void cookie;
  });

  it("never stores passwords, tokens, cookies or email addresses in audit rows", async () => {
    const { email } = await register();
    await login(email);
    await auth("POST", "/request-password-reset", { body: { email } });
    const resetToken = tokenOf(mailbox.lastLink(email)!);
    await auth("POST", "/reset-password", {
      body: { token: resetToken, newPassword: NEW_PASSWORD },
    });
    const session = (
      await q<{ token: string }>(`SELECT token FROM sessions`)
    )[0];

    const dump = JSON.stringify(await q(`SELECT * FROM audit_logs`));
    expect(dump.length).toBeGreaterThan(50);
    for (const secret of [
      PASSWORD,
      NEW_PASSWORD,
      resetToken,
      email,
      "set-cookie",
      "styleup.session_token",
      ...(session ? [session.token] : []),
    ]) {
      expect(
        dump,
        `audit rows must not contain ${secret.slice(0, 6)}…`,
      ).not.toContain(secret);
    }
  });

  it("does not record failed sign-ins as successes", async () => {
    const { email } = await register();
    await q(`DELETE FROM sessions`);
    const before = (await audit("auth.signed_in")).length;
    const bad = await login(email, "definitely-the-wrong-passphrase-1");
    expect(bad.response.status).toBe(401);
    expect((await audit("auth.signed_in")).length).toBe(before);
  });

  it("is append-only: audit rows cannot be changed or deleted", async () => {
    await register();
    await expect(q(`UPDATE audit_logs SET action = 'x.y'`)).rejects.toThrow(
      /append-only/,
    );
    await expect(q(`DELETE FROM audit_logs`)).rejects.toThrow(/append-only/);
  });

  it("does not let an audit outage block sign-in (observational events are best-effort)", async () => {
    const { email } = await register();
    await getPool().query(`
      CREATE FUNCTION test_block_signin_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.action = 'auth.signed_in' THEN RAISE EXCEPTION 'simulated audit outage'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER test_block BEFORE INSERT ON audit_logs
        FOR EACH ROW EXECUTE FUNCTION test_block_signin_audit();`);
    try {
      const before = (await audit("auth.signed_in")).length;
      const result = await login(email);
      expect(result.response.status).toBe(200);
      expect((await audit("auth.signed_in")).length).toBe(before);
    } finally {
      await getPool().query(`
        DROP TRIGGER test_block ON audit_logs;
        DROP FUNCTION test_block_signin_audit();`);
    }
  });
});

describe.skipIf(!dbEnabled)("account lifecycle (disable / reactivate)", () => {
  beforeEach(async () => {
    await resetData();
    mailbox.clear();
  });
  afterAll(closePool);

  it("requires the admin.users.disable permission", async () => {
    const { email } = await register();
    const target = await userId(email);
    for (const role of ["CLIENT", "PROFESSIONAL"] as const) {
      const actor: AuthUser = {
        id: await insertUser(role),
        role,
        emailVerified: true,
      };
      await expect(
        disableAccount({ actor, targetUserId: target }),
      ).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      await expect(
        reactivateAccount({ actor, targetUserId: target }),
      ).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    }
    expect(
      (await q(`SELECT status FROM users WHERE id = $1`, [target]))[0]?.status,
    ).toBe("active");
  });

  it("refuses self-disable and unknown targets", async () => {
    const admin = await adminActor();
    await expect(
      disableAccount({ actor: admin, targetUserId: admin.id }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await expect(
      disableAccount({
        actor: admin,
        targetUserId: "00000000-0000-4000-8000-00000000dead",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("disables, revokes every session immediately, audits, and keeps the data", async () => {
    const { email, cookie } = await register("CLIENT");
    await markVerified(email);
    const second = await login(email);
    const target = await userId(email);
    const admin = await adminActor();
    const me = await import("@/app/api/v1/users/me/route");
    const whoami = (c: string) =>
      api(me.GET, "GET", "/api/v1/users/me", { cookie: c, origin: null });
    expect((await whoami(cookie)).status).toBe(200);

    const result = await disableAccount({
      actor: admin,
      targetUserId: target,
      reason: "spam reports about shop@example.com",
      requestId: "req-lifecycle-1",
    });
    expect(result).toEqual({ sessionsRevoked: 2, alreadyDisabled: false });

    // Existing sessions stop working at once; new ones cannot be created.
    expect((await whoami(cookie)).status).toBe(401);
    expect((await whoami(second.cookie)).status).toBe(401);
    const attempt = await login(email);
    expect(attempt.response.status).toBe(403);
    expect(attempt.cookie).not.toContain("session_token");
    expect(
      (
        await auth("POST", "/sign-in/email", {
          body: { email, password: "wrong-password-entirely-9" },
        })
      ).status,
    ).toBeGreaterThanOrEqual(400);

    // Nothing is deleted.
    expect(
      (
        await q(`SELECT status, disabled_at FROM users WHERE id = $1`, [target])
      )[0],
    ).toMatchObject({
      status: "disabled",
    });
    expect(
      await q(`SELECT 1 FROM glow_ids WHERE user_id = $1`, [target]),
    ).toHaveLength(1);
    expect(
      await q(`SELECT 1 FROM client_profiles WHERE user_id = $1`, [target]),
    ).toHaveLength(1);
    expect(
      await q(`SELECT 1 FROM sessions WHERE user_id = $1`, [target]),
    ).toHaveLength(0);

    // The audit row names the actor and target but stores no reason text.
    const [row] = await audit("account.disabled");
    expect(row).toMatchObject({
      actor_user_id: admin.id,
      actor_role: "ADMIN",
      resource_id: target,
      request_id: "req-lifecycle-1",
      metadata: { targetRole: "CLIENT", sessionsRevoked: 2, hasReason: true },
    });
    expect(JSON.stringify(row)).not.toContain("spam reports");
    expect(JSON.stringify(row)).not.toContain("shop@example.com");
  });

  it("is idempotent: a repeat changes nothing and writes no second audit row", async () => {
    const { email } = await register();
    const target = await userId(email);
    const admin = await adminActor();
    await disableAccount({ actor: admin, targetUserId: target });
    const again = await disableAccount({ actor: admin, targetUserId: target });
    expect(again).toEqual({ sessionsRevoked: 0, alreadyDisabled: true });
    expect(await audit("account.disabled")).toHaveLength(1);
  });

  it("rolls everything back if the audit write fails", async () => {
    const { email } = await register();
    const target = await userId(email);
    const admin = await adminActor();
    await getPool().query(`
      CREATE FUNCTION test_block_disable_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.action = 'account.disabled' THEN RAISE EXCEPTION 'simulated audit failure'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER test_block BEFORE INSERT ON audit_logs
        FOR EACH ROW EXECUTE FUNCTION test_block_disable_audit();`);
    try {
      await expect(
        disableAccount({ actor: admin, targetUserId: target }),
      ).rejects.toThrow();
    } finally {
      await getPool().query(`
        DROP TRIGGER test_block ON audit_logs;
        DROP FUNCTION test_block_disable_audit();`);
    }
    expect(
      (await q(`SELECT status FROM users WHERE id = $1`, [target]))[0]?.status,
    ).toBe("active");
    expect(
      await q(`SELECT 1 FROM sessions WHERE user_id = $1`, [target]),
    ).toHaveLength(1);
    expect(await audit("account.disabled")).toHaveLength(0);
  });

  it("reactivates, audits, and lets the user sign in again", async () => {
    const { email } = await register();
    const target = await userId(email);
    const admin = await adminActor();
    await disableAccount({ actor: admin, targetUserId: target });
    expect((await login(email)).response.status).toBe(403);

    expect(
      await reactivateAccount({ actor: admin, targetUserId: target }),
    ).toEqual({ changed: true });
    expect(
      await reactivateAccount({ actor: admin, targetUserId: target }),
    ).toEqual({ changed: false });
    expect(await audit("account.reactivated")).toHaveLength(1);
    expect((await login(email)).response.status).toBe(200);
    const me = await import("@/app/api/v1/users/me/route");
    const { cookie } = await login(email);
    const body = await json(
      await api(me.GET, "GET", "/api/v1/users/me", { cookie, origin: null }),
    );
    expect(body.data.status).toBe("active");
  });

  it("mounts only the approved administrator routes", async () => {
    const { glob } = await import("node:fs/promises");
    const routes: string[] = [];
    for await (const file of glob("src/app/api/**/route.ts")) routes.push(file);
    expect(
      routes
        .filter((r) => /admin|disable|reactivate|role|status/i.test(r))
        .sort(),
    ).toEqual([
      "src/app/api/v1/admin/contact/route.ts",
      "src/app/api/v1/admin/notifications/route.ts",
      "src/app/api/v1/admin/users/[userId]/disable/route.ts",
      "src/app/api/v1/admin/users/[userId]/reactivate/route.ts",
      "src/app/api/v1/admin/users/[userId]/route.ts",
      "src/app/api/v1/admin/users/route.ts",
      "src/app/api/v1/admin/waitlist/route.ts",
    ]);
  });
});
