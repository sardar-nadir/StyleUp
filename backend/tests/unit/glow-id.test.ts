import { describe, expect, it } from "vitest";

import {
  GLOW_ID_LENGTH,
  GLOW_ID_PATTERN,
  generateGlowId,
} from "@/modules/glow-id/glow-id.generator";
import {
  identifierParamSchema,
  requestedGlowIdSchema,
  storedGlowIdSchema,
} from "@/modules/glow-id/glow-id.schemas";

describe("GlowID generator", () => {
  it("produces fixed-length ids in the database's allowed format", () => {
    for (let i = 0; i < 500; i += 1) {
      const id = generateGlowId();
      expect(id).toHaveLength(GLOW_ID_LENGTH);
      expect(id).toMatch(GLOW_ID_PATTERN);
      expect(id).toMatch(/^[a-hj-km-np-z2-9]+$/); // no 0/o/1/l/i look-alikes
    }
  });

  it("does not repeat in a large sample (random, not sequential)", () => {
    const seen = new Set(Array.from({ length: 20_000 }, generateGlowId));
    expect(seen.size).toBe(20_000);
  });

  it("uses every symbol position roughly uniformly (no obvious bias)", () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 31_000; i += 1) {
      for (const ch of generateGlowId())
        counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
    expect(counts.size).toBe(31);
    const expected = (31_000 * GLOW_ID_LENGTH) / 31;
    for (const n of counts.values()) {
      expect(n).toBeGreaterThan(expected * 0.9);
      expect(n).toBeLessThan(expected * 1.1);
    }
  });
});

describe("public identifier parameter", () => {
  const parse = (identifier: unknown) =>
    identifierParamSchema.safeParse({ identifier });

  it("normalises case and whitespace", () => {
    expect(parse("  AbC-123 ").data).toEqual({ identifier: "abc-123" });
    expect(parse("  A.B ").data).toEqual({ identifier: "a.b" });
  });

  it.each([
    "",
    "ab",
    "x".repeat(41),
    "has space",
    "a;b",
    "../etc",
    "-lead",
    "üñí",
  ])("rejects %j", (value) => {
    expect(parse(value).success).toBe(false);
  });

  it("rejects extra keys", () => {
    expect(
      identifierParamSchema.safeParse({ identifier: "abcd", other: 1 }).success,
    ).toBe(false);
  });
});

describe("GlowID length limits", () => {
  it("allows dotted IDs at both boundaries for new registrations", () => {
    expect(requestedGlowIdSchema.parse("@A.B")).toBe("a.b");
    const longest = `a.${"x".repeat(28)}`;
    expect(requestedGlowIdSchema.parse(longest)).toBe(longest);
  });

  it("keeps legacy IDs usable without allowing new ones over 30 characters", () => {
    for (const length of [31, 32]) {
      const legacy = "x".repeat(length);
      expect(
        identifierParamSchema.parse({ identifier: legacy }).identifier,
      ).toBe(legacy);
      expect(storedGlowIdSchema.parse(legacy)).toBe(legacy);
      expect(requestedGlowIdSchema.safeParse(legacy).success).toBe(false);
    }
  });
});
