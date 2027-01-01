import { beforeEach, describe, expect, it, vi } from "vitest";

import { createMemoryRateLimiter } from "@/server/http/rate-limit";

// The inbox budget lives in the database in production; memory is enough here.
vi.mock("@/server/http/db-rate-limit", () => ({
  createDatabaseRateLimiter: ({ limit }: { limit: number }) =>
    createMemoryRateLimiter({ limit, windowMs: 60_000 }),
}));

const input = {
  role: "client" as const,
  topic: "problem" as const,
  message: "The booking page did not load my times.",
  email: "ana@example.com",
};

const saved = vi.hoisted(() => vi.fn());
vi.mock("@/modules/contact/contact.repository", () => ({
  saveContactMessage: saved,
}));

async function load() {
  // Configuration is read once per module instance.
  vi.resetModules();
  const service = await import("@/modules/contact/contact.service");
  const { testMailbox } = await import("@/infrastructure/email/test-transport");
  testMailbox.clear();
  return { ...service, testMailbox };
}

describe("contact service", () => {
  beforeEach(() => {
    saved.mockReset();
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", "");
  });

  it("delivers to StyleUp's own inbox when none is configured", async () => {
    vi.stubEnv("CONTACT_INBOX_EMAIL", "");
    const { sendContactMessage, testMailbox } = await load();
    await expect(sendContactMessage(input)).resolves.toBe(true);
    expect(testMailbox.all()[0]?.to).toBe("styleuptech@gmail.com");
  });

  it("saves messages without configured email delivery", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { sendContactMessage, testMailbox } = await load();
    await expect(sendContactMessage(input)).resolves.toBe(true);
    expect(saved).toHaveBeenCalledWith(input);
    expect(testMailbox.all()).toHaveLength(0);
  });

  it("delivers to the configured inbox with the visitor as Reply-To", async () => {
    vi.stubEnv("CONTACT_INBOX_EMAIL", "team@styleup.example");
    const { sendContactMessage, testMailbox } = await load();
    await expect(sendContactMessage(input)).resolves.toBe(true);
    const [message] = testMailbox.all();
    expect(testMailbox.all()).toHaveLength(1);
    expect(message?.to).toBe("team@styleup.example");
    expect(message?.replyTo).toBe("ana@example.com");
    expect(message?.text).toContain(input.message);
  });

  it("drops a submission that filled the hidden field, without sending", async () => {
    vi.stubEnv("CONTACT_INBOX_EMAIL", "team@styleup.example");
    const { sendContactMessage, testMailbox } = await load();
    await expect(
      sendContactMessage({ ...input, website: "https://spam.example" }),
    ).resolves.toBe(false);
    expect(saved).not.toHaveBeenCalled();
    expect(testMailbox.all()).toHaveLength(0);
  });

  it("caps the whole inbox, whoever sends", async () => {
    vi.stubEnv("CONTACT_INBOX_EMAIL", "team@styleup.example");
    const { sendContactMessage } = await load();
    for (let sent = 0; sent < 120; sent += 1) await sendContactMessage(input);
    await expect(sendContactMessage(input)).rejects.toMatchObject({
      status: 429,
    });
  });
});
