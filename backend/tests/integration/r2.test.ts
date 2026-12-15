import { describe, expect, it, vi } from "vitest";

describe("presigned R2 upload", () => {
  // Signing is local: no request leaves the machine.
  it.each([
    [undefined, "testaccount.r2.cloudflarestorage.com"],
    ["default", "testaccount.r2.cloudflarestorage.com"],
    ["us", "testaccount.us.r2.cloudflarestorage.com"],
    ["eu", "testaccount.eu.r2.cloudflarestorage.com"],
    ["fedramp", "testaccount.fedramp.r2.cloudflarestorage.com"],
  ])(
    "uses the %s endpoint for S3 and presigned URLs",
    async (jurisdiction, host) => {
      vi.resetModules();
      vi.stubEnv("R2_JURISDICTION", jurisdiction);
      vi.stubEnv("R2_ACCOUNT_ID", "testaccount");
      vi.stubEnv("R2_ACCESS_KEY_ID", "test-key-id");
      vi.stubEnv("R2_SECRET_ACCESS_KEY", "test-only-not-a-secret");
      vi.stubEnv("R2_BUCKET_NAME", "test-bucket");
      const { createPresignedUploadUrl, getMediaStorage, getR2Client } =
        await import("@/infrastructure/storage/r2");

      const url = new URL(
        await createPresignedUploadUrl({
          key: "uploads/u1/file.png",
          contentType: "image/png",
          sizeBytes: 1234,
        }),
      );

      expect(url.host).toBe(host);
      expect(url.pathname).toBe("/test-bucket/uploads/u1/file.png");
      expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
      expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe(
        "content-length;content-type;host;if-none-match",
      );
      expect(url.search).not.toContain("checksum");
      const download = new URL(
        await getMediaStorage().signDownload(
          "media/verified/example.png",
          new Date(),
          60,
        ),
      );
      expect(download.host).toBe(host);
      expect(download.searchParams.get("X-Amz-Expires")).toBe("60");
      expect((await getR2Client().config.endpoint?.())?.hostname).toBe(host);
    },
  );

  it("rejects an unsupported jurisdiction", async () => {
    vi.resetModules();
    vi.stubEnv("R2_ACCOUNT_ID", "testaccount");
    vi.stubEnv("R2_ACCESS_KEY_ID", "test-key-id");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "test-only-not-a-secret");
    vi.stubEnv("R2_BUCKET_NAME", "test-bucket");
    vi.stubEnv("R2_JURISDICTION", "apac");
    const { getMediaStorage } = await import("@/infrastructure/storage/r2");
    expect(() => getMediaStorage()).toThrow(
      "Storage is temporarily unavailable",
    );
  });
});
