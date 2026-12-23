import { describe, expect, it } from "vitest";

import { matchesFileSignature } from "@/modules/media/file-signature";
import {
  createObjectKey,
  MAX_UPLOAD_BYTES,
  uploadRequestSchema,
} from "@/modules/media/upload-policy";

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(
    parts.flatMap((part) =>
      typeof part === "string" ? [...Buffer.from(part, "latin1")] : part,
    ),
  );

describe("upload policy", () => {
  it("limits type and size", () => {
    const allowed = (contentType: string, sizeBytes: number) =>
      uploadRequestSchema.safeParse({
        contentType,
        sizeBytes,
        purpose: "portfolio",
      }).success;

    expect(allowed("image/jpeg", MAX_UPLOAD_BYTES)).toBe(true);
    expect(allowed("image/jpeg", MAX_UPLOAD_BYTES + 1)).toBe(false);
    expect(allowed("video/mp4", 10)).toBe(false);
    expect(allowed("image/svg+xml", 10)).toBe(false);
    expect(allowed("image/png", 0)).toBe(false);
  });

  it("accepts profile photos as an upload purpose and nothing unknown", () => {
    const purpose = (value: string) =>
      uploadRequestSchema.safeParse({
        contentType: "image/jpeg",
        sizeBytes: 10,
        purpose: value,
      }).success;
    expect(purpose("profile_photo")).toBe(true);
    expect(purpose("avatar")).toBe(false);
  });

  it("generates server-side keys and rejects path-like owners", () => {
    expect(createObjectKey("user_1", "image/png")).toMatch(
      /^media\/verified\/user_1\/[0-9a-f-]{36}\.png$/,
    );
    expect(() => createObjectKey("../x", "image/png")).toThrow();
  });
});

describe("file signatures", () => {
  it.each([
    ["image/jpeg", bytes([0xff, 0xd8, 0xff, 0xe0])],
    ["image/png", bytes([0x89], "PNG", [0x0d, 0x0a, 0x1a, 0x0a])],
    ["image/webp", bytes("RIFF", [0, 0, 0, 0], "WEBP")],
  ] as const)("recognises %s", (type, head) => {
    expect(matchesFileSignature(head, type)).toBe(true);
  });

  it("rejects content that does not match the declared type", () => {
    expect(matchesFileSignature(bytes("<svg onload=x>"), "image/png")).toBe(
      false,
    );
    expect(
      matchesFileSignature(bytes([0, 0, 0, 0x18], "ftypheic"), "image/webp"),
    ).toBe(false);
  });
});
