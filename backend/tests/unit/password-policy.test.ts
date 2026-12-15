import { describe, expect, it } from "vitest";

import {
  checkPassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/modules/auth/password-policy";

describe("password policy", () => {
  it("accepts long passphrases without composition rules", () => {
    expect(checkPassword("orbit-lantern-quartz-91")).toBeNull();
    expect(checkPassword("correct horse battery staple")).toBeNull();
    expect(checkPassword("a".repeat(PASSWORD_MIN_LENGTH - 1) + "b")).toBeNull();
  });

  it("enforces the length bounds exactly", () => {
    expect(checkPassword("x1".repeat(4) + "yz".slice(0, 1))).toBe("too_short");
    expect(checkPassword("abcdefghi")).toBe("too_short");
    expect(checkPassword("abcdefghij".repeat(13))).toBe("too_long"); // 130
    const atMax = "abcdefghij".repeat(12) + "abcdefgh"; // 128
    expect(atMax).toHaveLength(PASSWORD_MAX_LENGTH);
    expect(checkPassword(atMax)).toBeNull();
    expect(checkPassword(atMax + "z")).toBe("too_long");
  });

  it("rejects common and trivial passwords, case-insensitively", () => {
    expect(checkPassword("Password123")).toBe("too_common");
    expect(checkPassword("QWERTYUIOP")).toBe("too_common");
    expect(checkPassword("aaaaaaaaaaaa")).toBe("repeated_character");
  });

  it("rejects passwords containing the email's local part", () => {
    expect(
      checkPassword("my-jordanlee-secret", { email: "JordanLee@example.com" }),
    ).toBe("contains_email");
    // Very short local parts would block too much; they are ignored.
    expect(
      checkPassword("my-bob-password-1", { email: "bob@example.com" }),
    ).toBeNull();
  });

  it("counts characters, not bytes, so passphrases in any script work", () => {
    expect(checkPassword("пароль-пароль-пароль")).toBeNull();
  });
});
