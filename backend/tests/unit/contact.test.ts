import { describe, expect, it } from "vitest";

import { contactEnvSchema } from "@/config/env/schemas";
import { contactEmail } from "@/modules/contact/contact-email";
import { contactMessageSchema } from "@/modules/contact/contact.schemas";

const valid = {
  role: "professional",
  topic: "idea",
  message: "Let clients save a Look before they book it.",
};

describe("contact messages", () => {
  it("accepts a message without role, name or email", () => {
    expect(contactMessageSchema.safeParse(valid).success).toBe(true);
    expect(
      contactMessageSchema.safeParse({
        topic: "praise",
        message: valid.message,
      }).success,
    ).toBe(true);
    expect(
      contactMessageSchema.safeParse({ ...valid, name: "", email: " " }).data,
    ).toMatchObject({ name: undefined, email: undefined });
  });

  it("rejects unknown fields, topics, roles and short or long messages", () => {
    const bad = [
      { ...valid, role: "admin" },
      { ...valid, topic: "spam" },
      { ...valid, world: "hair" },
      { ...valid, to: "someone@example.com" },
      { ...valid, message: "hi" },
      { ...valid, message: "x".repeat(2001) },
      { ...valid, email: "not-an-email" },
    ];
    for (const input of bad) {
      expect(contactMessageSchema.safeParse(input).success).toBe(false);
    }
  });

  it("strips line breaks and control characters from the name", () => {
    const parsed = contactMessageSchema.parse({
      ...valid,
      name: "Ana\r\nBcc: x@y.z",
    });
    expect(parsed.name).not.toMatch(/[\r\n]/);
  });

  it("goes to the configured inbox with the visitor only as Reply-To", () => {
    const input = contactMessageSchema.parse({ ...valid, email: "Ana@Ex.com" });
    const message = contactEmail("inbox@styleup.example", input);
    expect(message.to).toBe("inbox@styleup.example");
    expect(message.replyTo).toBe("ana@ex.com");
    expect(message.subject).toBe("StyleUp contact: Idea, from a professional");
    expect(message.text).toContain(valid.message);
  });

  it("keeps visitor text out of the subject and escapes it in HTML", () => {
    const input = contactMessageSchema.parse({
      ...valid,
      name: "<b>Ana</b>",
      message: '<script>alert("x")</script> and more text',
    });
    const message = contactEmail("inbox@styleup.example", input);
    expect(message.subject).not.toContain("Ana");
    expect(message.html).not.toContain("<script>");
    expect(message.html).not.toContain("<b>Ana");
    expect(message.html).toContain("&lt;script&gt;");
    expect(message.replyTo).toBeUndefined();
  });

  it("leaves the sender out of the subject when no role was chosen", () => {
    const input = contactMessageSchema.parse({
      topic: "praise",
      message: valid.message,
    });
    expect(contactEmail("inbox@styleup.example", input).subject).toBe(
      "StyleUp contact: Kind words",
    );
  });

  it("uses StyleUp's inbox unless another is set, and rejects a non-address", () => {
    const inbox = (value?: string) =>
      contactEnvSchema.parse({ CONTACT_INBOX_EMAIL: value })
        .CONTACT_INBOX_EMAIL;
    expect(inbox()).toBe("styleuptech@gmail.com");
    expect(inbox("")).toBe("styleuptech@gmail.com");
    expect(inbox("team@styleup.example")).toBe("team@styleup.example");
    expect(
      contactEnvSchema.safeParse({ CONTACT_INBOX_EMAIL: "nope" }).success,
    ).toBe(false);
  });
});
