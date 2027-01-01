import { afterAll, beforeEach, describe, expect, it } from "vitest";

import * as inbox from "@/app/api/v1/admin/contact/route";
import * as adminNotifications from "@/app/api/v1/admin/notifications/route";
import * as contact from "@/app/api/v1/contact/route";
import * as notifications from "@/app/api/v1/notifications/route";
import {
  api,
  auth,
  cookieOf,
  json,
  markVerified,
  PASSWORD,
  uniqueEmail,
} from "./app";
import { closePool, dbEnabled, getPool, resetData } from "./helpers";

const inboxPath = "/api/v1/admin/contact";
const adminPath = "/api/v1/admin/notifications";
const memberPath = "/api/v1/notifications";
let fixtureAddress = 0;

async function account(
  role: "CLIENT" | "PROFESSIONAL" | "ADMIN",
  verified = true,
) {
  const email = uniqueEmail("communications");
  const response = await auth("POST", "/sign-up/email", {
    ip: `198.51.100.${++fixtureAddress}`,
    body: {
      name: "StyleUp Test",
      email,
      password: PASSWORD,
      accountType: role === "ADMIN" ? "CLIENT" : role,
    },
  });
  expect(response.status).toBe(200);
  if (verified) await markVerified(email);
  if (role === "ADMIN")
    await getPool().query("UPDATE users SET role='ADMIN' WHERE email=$1", [
      email,
    ]);
  const {
    rows: [user],
  } = await getPool().query("SELECT id FROM users WHERE email=$1", [email]);
  return { id: user.id, cookie: cookieOf(response) };
}

describe.runIf(dbEnabled)("admin communications", () => {
  beforeEach(resetData);
  afterAll(closePool);

  it("stores public contact submissions only for verified admins, drops honeypots, and pages safely", async () => {
    const admin = await account("ADMIN");
    const unverified = await account("ADMIN", false);
    const client = await account("CLIENT");
    const body = {
      topic: "question",
      name: "Test Sender",
      email: "test@example.test",
      message: "When will more appointments be available?",
    };
    const submit = (payload: object) =>
      api(contact.POST, "POST", "/api/v1/contact", { body: payload });
    expect((await submit(body)).status).toBe(200);
    expect(
      (await submit({ ...body, message: "Thank you for your help." })).status,
    ).toBe(200);
    expect((await submit({ ...body, website: "autofilled" })).status).toBe(200);
    expect((await api(inbox.GET, "GET", inboxPath)).status).toBe(401);
    for (const cookie of [client.cookie, unverified.cookie]) {
      expect((await api(inbox.GET, "GET", inboxPath, { cookie })).status).toBe(
        403,
      );
    }
    const options = { cookie: admin.cookie };
    const first = await json(
      await api(inbox.GET, "GET", inboxPath + "?limit=1", options),
    );
    expect(first.data[0]).toMatchObject({
      email: body.email,
      topic: body.topic,
      name: body.name,
    });
    const second = await json(
      await api(
        inbox.GET,
        "GET",
        inboxPath + "?limit=1&cursor=" + first.meta.nextCursor,
        options,
      ),
    );
    expect(second.data[0].id).not.toBe(first.data[0].id);
    expect(second.meta.nextCursor).toBeNull();
    const { rows } = await getPool().query(
      "SELECT metadata FROM audit_logs WHERE action='admin.contact_listed' AND actor_user_id=$1",
      [admin.id],
    );
    expect(rows).toEqual([
      { metadata: { returned: 1 } },
      { metadata: { returned: 1 } },
    ]);
  });

  it("publishes once to the verified active audience and keeps announcements private", async () => {
    const admin = await account("ADMIN");
    const client = await account("CLIENT");
    const professional = await account("PROFESSIONAL");
    const unchecked = await account("CLIENT", false);
    const disabled = await account("CLIENT");
    await getPool().query(
      "UPDATE users SET status='disabled', disabled_at=now() WHERE id=$1",
      [disabled.id],
    );

    const body = {
      idempotencyKey: crypto.randomUUID(),
      title: "Brooklyn update",
      message: "More appointment times are available in Brooklyn.",
    };
    const publish = (cookie: string, origin?: string) =>
      api(adminNotifications.POST, "POST", adminPath, { cookie, body, origin });
    expect((await publish(client.cookie)).status).toBe(403);
    expect(
      (await publish(admin.cookie, "https://elsewhere.example")).status,
    ).toBe(403);
    const attempts = await Promise.all([
      publish(admin.cookie),
      publish(admin.cookie),
    ]);
    for (const response of attempts) {
      expect(response.status).toBe(200);
      expect((await json(response)).data).toEqual({
        id: body.idempotencyKey,
        recipientCount: 2,
      });
    }
    expect(
      (
        await api(adminNotifications.GET, "GET", adminPath, {
          cookie: client.cookie,
        })
      ).status,
    ).toBe(403);
    const history = await json(
      await api(adminNotifications.GET, "GET", adminPath, {
        cookie: admin.cookie,
      }),
    );
    expect(history.data).toMatchObject([
      { id: body.idempotencyKey, recipientCount: 2 },
    ]);

    const later = await account("CLIENT");
    expect((await api(notifications.GET, "GET", memberPath)).status).toBe(401);
    expect(
      (
        await api(notifications.GET, "GET", memberPath, {
          cookie: unchecked.cookie,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await api(notifications.GET, "GET", memberPath, {
          cookie: disabled.cookie,
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await json(
          await api(notifications.GET, "GET", memberPath, {
            cookie: later.cookie,
          }),
        )
      ).data,
    ).toEqual([]);
    for (const recipient of [client, professional]) {
      const received = await json(
        await api(notifications.GET, "GET", memberPath, {
          cookie: recipient.cookie,
        }),
      );
      expect(received.data).toEqual([
        {
          id: body.idempotencyKey,
          title: body.title,
          message: body.message,
          createdAt: expect.any(String),
        },
      ]);
    }
    const { rows } = await getPool().query(
      "SELECT metadata FROM audit_logs WHERE action='admin.notification_sent' AND actor_user_id=$1",
      [admin.id],
    );
    expect(rows).toEqual([{ metadata: { recipientCount: 2 } }]);
  });
});
