import { describe, expect, it } from "vitest";

import {
  passwordResetEmail,
  verificationEmail,
} from "@/modules/auth/auth-emails";

describe("auth emails", () => {
  const url = "https://styleup.example/reset-password?token=abc&x=1";

  it("addresses the recipient and carries the link in text and html", () => {
    for (const message of [
      verificationEmail("a@b.co", url),
      passwordResetEmail("a@b.co", url),
    ]) {
      expect(message.to).toBe("a@b.co");
      expect(message.subject.length).toBeGreaterThan(5);
      expect(message.text).toContain(url);
      expect(message.html).toContain("token=abc&amp;x=1");
    }
  });

  it("escapes markup in the link, so a hostile value cannot inject HTML", () => {
    const hostile = 'https://x.example/?a="><script>alert(1)</script>';
    const { html } = verificationEmail("a@b.co", hostile);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain('"><');
    expect(html).toContain("&lt;script&gt;");
  });

  it("does not echo the recipient's address into the body", () => {
    const { html, text } = passwordResetEmail("secret.person@example.com", url);
    expect(html + text).not.toContain("secret.person");
  });
});
