import { afterAll, describe, expect, it, vi } from "vitest";

import * as admin from "@/app/api/v1/admin/users/route";
import * as policy from "@/app/api/v1/auth-policy/route";
import * as clients from "@/app/api/v1/clients/me/route";
import * as professionals from "@/app/api/v1/professionals/me/route";
import * as me from "@/app/api/v1/users/me/route";
import * as email from "@/infrastructure/email";
import * as env from "@/config/env/server";

import {
  api,
  auth,
  json,
  login,
  mailbox,
  markVerified,
  register,
  uniqueEmail,
} from "./app";
import { closePool, dbEnabled, getPool, resetData } from "./helpers";

describe.skipIf(!dbEnabled)("configurable email verification", () => {
  afterAll(closePool);

  it("allows both public roles, preserves real status and restores authorization immediately when required", async () => {
    await resetData();
    mailbox.clear();
    const setting = vi
      .spyOn(env, "getEmailVerificationEnv")
      .mockReturnValue({ EMAIL_VERIFICATION_REQUIRED: false });
    vi.spyOn(email, "emailDeliveryAvailable").mockReturnValue(false);
    const guestPolicy = () => api(policy.GET, "GET", "/api/v1/auth-policy");
    expect((await json(await guestPolicy())).data).toEqual({
      emailVerificationRequired: false,
      passwordRecoveryAvailable: false,
    });

    const address = uniqueEmail("booking-test");
    const client = await register("CLIENT", {
      email: `  ${address.toUpperCase()}  `,
      glowId: "luna-studio",
    });
    const professional = await register("PROFESSIONAL", {
      glowId: "iris-studio",
    });
    expect(client.status).toBe(200);
    expect(professional.status).toBe(200);
    expect(mailbox.to(address)).toHaveLength(0);
    expect(mailbox.to(professional.email)).toHaveLength(0);
    for (const [account, addressToUse, role, glowId] of [
      [client, address, "CLIENT", "luna-studio"],
      [professional, professional.email, "PROFESSIONAL", "iris-studio"],
    ] as const) {
      const signedIn = await login(addressToUse);
      expect(signedIn.response.status).toBe(200);
      expect(
        (
          await json(
            await api(me.GET, "GET", "/api/v1/users/me", {
              cookie: account.cookie,
            }),
          )
        ).data,
      ).toMatchObject({
        role,
        glowId,
        email: addressToUse,
        emailVerified: false,
        emailVerificationRequired: false,
      });
    }
    const patchClient = () =>
      api(clients.PATCH, "PATCH", "/api/v1/clients/me", {
        cookie: client.cookie,
        body: { city: "Leeds" },
      });
    const patchProfessional = () =>
      api(professionals.PATCH, "PATCH", "/api/v1/professionals/me", {
        cookie: professional.cookie,
        body: { bio: "Hair stylist", isPublic: true },
      });
    expect((await patchClient()).status).toBe(200);
    const published = await patchProfessional();
    expect(published.status).toBe(200);
    expect(
      (await json(published)).data.onboarding.steps.some(
        (step: { key: string }) => step.key === "email_verified",
      ),
    ).toBe(false);
    expect(
      (
        await api(professionals.PATCH, "PATCH", "/api/v1/professionals/me", {
          cookie: client.cookie,
          body: { bio: "Other profile" },
        })
      ).status,
    ).toBe(403);

    const stored = await getPool().query(
      "SELECT email_verified FROM users WHERE email IN ($1,$2)",
      [address, professional.email],
    );
    expect(stored.rows).toEqual([
      { email_verified: false },
      { email_verified: false },
    ]);
    await getPool().query("UPDATE users SET role = 'ADMIN' WHERE email=$1", [
      professional.email,
    ]);
    expect(
      (
        await api(admin.GET, "GET", "/api/v1/admin/users", {
          cookie: professional.cookie,
        })
      ).status,
    ).toBe(403);
    await getPool().query(
      "UPDATE users SET role = 'PROFESSIONAL' WHERE email=$1",
      [professional.email],
    );

    setting.mockReturnValue({ EMAIL_VERIFICATION_REQUIRED: true });
    expect((await patchClient()).status).toBe(403);
    expect((await patchProfessional()).status).toBe(403);
    await markVerified(address);
    expect((await patchClient()).status).toBe(200);

    for (const recoveryEmail of [address, uniqueEmail("unknown")]) {
      const reset = await auth("POST", "/request-password-reset", {
        body: { email: recoveryEmail },
      });
      expect(reset.status).toBe(503);
      expect((await json(reset)).code).toBe("PASSWORD_RECOVERY_UNAVAILABLE");
    }

    expect(
      (await register("CLIENT", { email: ` ${address.toUpperCase()} ` }))
        .status,
    ).toBe(422);
    expect(
      (await register("PROFESSIONAL", { glowId: "luna-studio" })).status,
    ).toBe(409);
    for (const [index, invalid] of [
      "nova@",
      "nova@@example.com",
      "no va@example.com",
      "nova@sub-.example.com",
      `${"x".repeat(65)}@example.com`,
    ].entries()) {
      const bad = await auth("POST", "/sign-up/email", {
        ip: `192.0.2.${index + 1}`,
        body: {
          name: "Nova",
          email: invalid,
          password: "sunset-orbit-melody-43",
          accountType: "PROFESSIONAL",
        },
      });
      expect(bad.status).toBe(400);
    }
  });
});
