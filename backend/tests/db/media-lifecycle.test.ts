import sharp from "sharp";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import * as mediaRoute from "@/app/api/v1/media/[mediaId]/route";
import * as uploads from "@/app/api/v1/media/uploads/route";
import { mediaEnvSchema } from "@/config/env/schemas";
import type { AuthUser } from "@/modules/auth/authorization";
import { createMediaService } from "@/modules/media/media.service";
import type { UploadRequest } from "@/modules/media/upload-policy";

import { api, json, markVerified, register } from "./app";
import {
  closePool,
  dbEnabled,
  getPool,
  getTestDb,
  insertUser,
  resetData,
} from "./helpers";
import { TestStorage } from "./media-storage";

const MAX_BYTES = 5_000_000;
const requestId = "media-test-request";
let jpeg: Buffer;
let png: Buffer;
let webp: Buffer;

function harness(
  overrides: Partial<ReturnType<typeof mediaEnvSchema.parse>> = {},
) {
  const objects = new TestStorage();
  let now = new Date("2030-01-01T00:00:00Z");
  const service = createMediaService({
    database: getTestDb,
    storage: () => objects,
    clock: () => now,
    getLimits: () => mediaEnvSchema.parse(overrides),
  });
  return {
    ...service,
    objects,
    advance(minutes: number) {
      now = new Date(now.getTime() + minutes * 60_000);
    },
  };
}

type Harness = ReturnType<typeof harness>;

async function actor(
  role: "CLIENT" | "PROFESSIONAL",
  emailVerified = true,
): Promise<AuthUser> {
  return { id: await insertUser(role), role, emailVerified };
}

const request = (
  user: AuthUser,
  contentType: UploadRequest["contentType"] = "image/jpeg",
  bytes = jpeg,
): UploadRequest => ({
  contentType,
  sizeBytes: bytes.length,
  purpose: user.role === "PROFESSIONAL" ? "portfolio" : "appointment_reference",
  visibility: "private",
});

function put(
  h: Harness,
  url: string,
  bytes: Buffer,
  contentType = "image/jpeg",
) {
  h.objects.objects.set(new URL(url).pathname.slice(1), { contentType, bytes });
}

async function publishedProfessional() {
  const user = await actor("PROFESSIONAL");
  await getPool().query(
    "INSERT INTO professional_profiles (user_id, slug, display_name, timezone, is_public) VALUES ($1, 'public-media-pro', 'Pro', 'UTC', true)",
    [user.id],
  );
  return user;
}

describe.skipIf(!dbEnabled)("managed media on PostgreSQL", () => {
  beforeAll(async () => {
    const source = sharp({
      create: { width: 2200, height: 100, channels: 3, background: "#577599" },
    });
    [jpeg, png, webp] = await Promise.all([
      source
        .clone()
        .withExif({ IFD0: { Artist: "Private test metadata" } })
        .jpeg()
        .toBuffer(),
      source.clone().png().toBuffer(),
      source.clone().webp().toBuffer(),
    ]);
  });
  beforeEach(resetData);
  afterAll(closePool);

  it.each([["image/jpeg"], ["image/png"], ["image/webp"]] as const)(
    "verifies and resizes %s and only signs the canonical key",
    async (type) => {
      const user = await publishedProfessional();
      const h = harness();
      const bytes =
        type === "image/png" ? png : type === "image/webp" ? webp : jpeg;
      const opened = await h.authorizeUpload(
        user,
        { ...request(user, type, bytes), visibility: "public" },
        requestId,
      );
      const { id } = opened.asset;
      expect(opened.asset.status).toBe("pending");
      expect(opened.upload.expiresAt).toBe("2030-01-01T00:05:00.000Z");
      expect(opened.upload.headers["If-None-Match"]).toBe("*");
      expect(h.objects.uploads[0]).toContain("/staging/");
      await expect(h.getMedia(null, id)).rejects.toMatchObject({ status: 404 });
      expect((await h.getMedia(user, id)).download).toBeNull();
      put(h, opened.upload.url, bytes, type);
      const outcomes = await Promise.all([
        h.completeUpload(user, id, requestId),
        h.completeUpload(user, id, requestId),
      ]);
      expect(outcomes).toEqual([
        expect.objectContaining({ status: "verified", width: 1920 }),
        expect.objectContaining({ status: "verified", width: 1920 }),
      ]);
      expect(h.objects.verifiedWrites).toHaveLength(1);
      const publicView = await h.getMedia(null, id);
      expect(publicView.asset).not.toHaveProperty("ownerId");
      expect(publicView.asset).not.toHaveProperty("rejectionReason");
      expect(publicView.download?.url).toContain("/verified/");
      expect(publicView.download?.expiresAt).toBe("2030-01-01T00:01:00.000Z");
      const optimized = h.objects.objects.get(h.objects.verifiedWrites[0]!)!;
      const meta = await sharp(optimized.bytes).metadata();
      if (type === "image/jpeg")
        expect((await sharp(jpeg).metadata()).exif).toBeDefined();
      expect(meta.exif).toBeUndefined();
      expect(meta.width).toBe(1920);
      await getPool().query(
        "UPDATE professional_profiles SET is_public = false WHERE user_id = $1",
        [user.id],
      );
      await expect(h.getMedia(null, id)).rejects.toMatchObject({ status: 404 });
    },
  );

  it("deletes the original upload once completion commits, with cleanup as the fallback", async () => {
    const user = await actor("CLIENT");
    const h = harness();
    const original = (url: string) => new URL(url).pathname.slice(1);
    const row = async (id: string) =>
      (
        await getPool().query<{
          staging_bytes: number;
          reserved_bytes: string;
          cleanup_after: Date;
        }>(
          "SELECT staging_bytes, reserved_bytes, cleanup_after FROM media_assets WHERE id = $1",
          [id],
        )
      ).rows[0]!;

    // Verified: the original goes at once; the reservation and cleanup time stay
    // until the signed upload URL has expired.
    const ok = await h.authorizeUpload(user, request(user), requestId);
    put(h, ok.upload.url, jpeg);
    const reserved = await row(ok.asset.id);
    expect(await h.completeUpload(user, ok.asset.id, requestId)).toMatchObject({
      status: "verified",
    });
    expect(h.objects.objects.has(original(ok.upload.url))).toBe(false);
    const verified = await row(ok.asset.id);
    expect(verified.staging_bytes).toBe(jpeg.length);
    expect(verified.cleanup_after).toEqual(reserved.cleanup_after);
    // A retried completion changes nothing.
    expect(await h.completeUpload(user, ok.asset.id, requestId)).toMatchObject({
      status: "verified",
    });
    expect(h.objects.verifiedWrites).toHaveLength(1);

    // Rejected: the invalid original is deleted too.
    const bad = await h.authorizeUpload(user, request(user), requestId);
    put(h, bad.upload.url, Buffer.alloc(jpeg.length));
    expect(await h.completeUpload(user, bad.asset.id, requestId)).toMatchObject(
      { status: "rejected" },
    );
    expect(h.objects.objects.has(original(bad.upload.url))).toBe(false);

    // A failed deletion still completes; the scheduled cleanup removes it later.
    const kept = await h.authorizeUpload(user, request(user), requestId);
    put(h, kept.upload.url, jpeg);
    h.objects.failDelete = true;
    expect(
      await h.completeUpload(user, kept.asset.id, requestId),
    ).toMatchObject({ status: "verified" });
    expect(h.objects.objects.has(original(kept.upload.url))).toBe(true);
    h.objects.failDelete = false;

    h.advance(21);
    expect(await h.cleanup()).toMatchObject({ failed: 0 });
    expect(h.objects.objects.has(original(kept.upload.url))).toBe(false);
    for (const key of h.objects.verifiedWrites)
      expect(h.objects.objects.has(key)).toBe(true);
    for (const id of [ok.asset.id, kept.asset.id]) {
      const settled = await row(id);
      expect(settled.staging_bytes).toBe(0);
      expect(settled.cleanup_after).toBeNull();
    }
  });

  it("keeps client references private and denies non-owners or unverified writes", async () => {
    const client = await actor("CLIENT");
    const other = await actor("CLIENT");
    const h = harness();
    await expect(
      h.authorizeUpload(
        { ...client, emailVerified: false },
        request(client),
        requestId,
      ),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      h.authorizeUpload(
        client,
        { ...request(client), purpose: "portfolio" },
        requestId,
      ),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      h.authorizeUpload(
        client,
        { ...request(client), visibility: "public" },
        requestId,
      ),
    ).rejects.toMatchObject({ status: 403 });
    const opened = await h.authorizeUpload(client, request(client), requestId);
    put(h, opened.upload.url, jpeg);
    const id = opened.asset.id;
    await expect(h.completeUpload(other, id, requestId)).rejects.toMatchObject({
      status: 404,
    });
    await h.completeUpload(client, id, requestId);
    await expect(h.getMedia(other, id)).rejects.toMatchObject({ status: 404 });
    await expect(h.getMedia(null, id)).rejects.toMatchObject({ status: 404 });
    await expect(h.deleteMedia(other, id, requestId)).rejects.toMatchObject({
      status: 404,
    });
    expect((await h.deleteMedia(client, id, requestId)).status).toBe("deleted");
    expect(await h.getMedia(client, id)).toMatchObject({
      asset: { status: "deleted" },
      download: null,
    });
    expect(h.objects.objects.has(h.objects.verifiedWrites[0]!)).toBe(false);
    // The original upload was already deleted when completion committed.
    expect(h.objects.objects.size).toBe(0);
    h.advance(21);
    expect(await h.cleanup()).toMatchObject({ cleaned: 1 });
    expect(h.objects.objects.size).toBe(0);
  });

  it("rejects false size, false content type, signature spoofing and corrupted images", async () => {
    const user = await actor("CLIENT");
    const h = harness();
    const corrupt = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff]),
      Buffer.alloc(jpeg.length - 3),
    ]);
    for (const [bytes, contentType] of [
      [Buffer.concat([jpeg, Buffer.from("extra")]), "image/jpeg"],
      [jpeg, "image/png"],
      [Buffer.alloc(jpeg.length), "image/jpeg"],
      [corrupt, "image/jpeg"],
    ] as const) {
      const opened = await h.authorizeUpload(user, request(user), requestId);
      put(h, opened.upload.url, bytes, contentType);
      expect(
        await h.completeUpload(user, opened.asset.id, requestId),
      ).toMatchObject({
        status: "rejected",
        rejectionReason: "invalid_image",
      });
    }
    expect(h.objects.verifiedWrites).toHaveLength(0);
  });

  it("serializes concurrent global reservations across different users", async () => {
    const pro = await actor("PROFESSIONAL");
    const client = await actor("CLIENT");
    const reservation = MAX_BYTES + jpeg.length;
    const h = harness({ MEDIA_GLOBAL_STORAGE_BYTES: 2 * reservation - 1 });
    const outcomes = await Promise.allSettled([
      h.authorizeUpload(pro, request(pro), requestId),
      h.authorizeUpload(client, request(client), requestId),
    ]);
    expect(
      outcomes.filter(({ status }) => status === "fulfilled"),
    ).toHaveLength(1);
    expect(outcomes.find(({ status }) => status === "rejected")).toMatchObject({
      reason: { status: 503 },
    });
    expect(h.objects.uploads).toHaveLength(1);
    const {
      rows: [row],
    } = await getPool().query(
      "SELECT sum(reserved_bytes)::int AS used FROM media_assets",
    );
    expect(row.used).toBe(reservation);
  });

  it("enforces owner storage and role-specific daily quotas", async () => {
    const client = await actor("CLIENT");
    const pro = await actor("PROFESSIONAL");
    const h = harness({
      MEDIA_CLIENT_DAILY_UPLOADS: 1,
      MEDIA_PRO_STORAGE_BYTES: MAX_BYTES + jpeg.length,
    });
    await h.authorizeUpload(client, request(client), requestId);
    await expect(
      h.authorizeUpload(client, request(client), requestId),
    ).rejects.toMatchObject({ status: 429 });
    await h.authorizeUpload(pro, request(pro), requestId);
    await expect(
      h.authorizeUpload(pro, request(pro), requestId),
    ).rejects.toMatchObject({ status: 409 });
    h.advance(24 * 60);
    await h.authorizeUpload(client, request(client), requestId);
  });

  it("precharges retries, stops new signing at the operation cap and preserves deletion", async () => {
    const user = await actor("CLIENT");
    const h = harness({ MEDIA_MONTHLY_CLASS_A: 3, MEDIA_MONTHLY_CLASS_B: 2 });
    const opened = await h.authorizeUpload(user, request(user), requestId);
    const id = opened.asset.id;
    await expect(h.completeUpload(user, id, requestId)).rejects.toMatchObject({
      status: 409,
    });
    put(h, opened.upload.url, jpeg);
    expect((await h.completeUpload(user, id, requestId)).status).toBe(
      "verified",
    );
    await expect(
      h.authorizeUpload(user, request(user), requestId),
    ).rejects.toMatchObject({ status: 503 });
    await expect(h.getMedia(user, id)).rejects.toMatchObject({ status: 503 });
    expect(h.objects.downloads).toHaveLength(0);
    expect((await h.deleteMedia(user, id, requestId)).status).toBe("deleted");
    const { rows } = await getPool().query(
      "SELECT key, count::int FROM media_usage_counters ORDER BY key",
    );
    expect(rows).toEqual(
      expect.arrayContaining([
        { key: "media:2030-01:class-a", count: 3 },
        { key: "media:2030-01:class-b", count: 2 },
        { key: "media:2030-01:verification-attempts", count: 2 },
        { key: "media:2030-01:backend-get", count: 2 },
        { key: "media:2030-01:backend-put", count: 1 },
        // The original upload after completion, then the deleted image.
        { key: "media:2030-01:backend-delete", count: 2 },
      ]),
    );
  });

  it("uses the prepaid verification credit when an authorization reaches both operation caps", async () => {
    const user = await actor("CLIENT");
    const h = harness({ MEDIA_MONTHLY_CLASS_A: 2, MEDIA_MONTHLY_CLASS_B: 1 });
    const opened = await h.authorizeUpload(user, request(user), requestId);
    put(h, opened.upload.url, jpeg);
    await expect(
      h.authorizeUpload(user, request(user), requestId),
    ).rejects.toMatchObject({ status: 503 });
    expect(
      (await h.completeUpload(user, opened.asset.id, requestId)).status,
    ).toBe("verified");
  });

  it("cleans expired staging and orphaned canonical writes, retaining the quota until confirmed", async () => {
    const user = await actor("CLIENT");
    const h = harness({ MEDIA_GLOBAL_STORAGE_BYTES: MAX_BYTES + jpeg.length });
    const opened = await h.authorizeUpload(user, request(user), requestId);
    put(h, opened.upload.url, jpeg);
    // Model a canonical write that succeeded just before the database transaction rolled back.
    h.objects.objects.set(
      h.objects.uploads[0]!.replace("/staging/", "/verified/"),
      { contentType: "image/jpeg", bytes: jpeg },
    );
    expect(await h.cleanup()).toMatchObject({ examined: 0 });
    h.advance(21);
    h.objects.failDelete = true;
    expect(await h.cleanup()).toMatchObject({ failed: 1 });
    await expect(
      h.authorizeUpload(user, request(user), requestId),
    ).rejects.toMatchObject({ status: 503 });
    h.advance(6);
    h.objects.failDelete = false;
    const cleanup = await Promise.all([h.cleanup(1), h.cleanup(1)]);
    expect(cleanup.map(({ cleaned }) => cleaned).sort()).toEqual([0, 1]);
    expect(cleanup.every(({ failed }) => failed === 0)).toBe(true);
    expect(h.objects.objects.size).toBe(0);
    expect((await h.getMedia(user, opened.asset.id)).asset).toMatchObject({
      status: "rejected",
      rejectionReason: "expired",
    });
    expect(
      (await h.authorizeUpload(user, request(user), requestId)).asset.status,
    ).toBe("pending");
  });

  it("returns 503 for unconfigured R2 and leaves unrelated routes live", async () => {
    for (const key of [
      "R2_ACCOUNT_ID",
      "R2_ACCESS_KEY_ID",
      "R2_SECRET_ACCESS_KEY",
      "R2_BUCKET_NAME",
    ]) {
      vi.stubEnv(key, "");
    }
    const client = await register("CLIENT");
    await markVerified(client.email);
    const response = await api(uploads.POST, "POST", "/api/v1/media/uploads", {
      cookie: client.cookie,
      body: {
        contentType: "image/png",
        sizeBytes: 100,
        purpose: "appointment_reference",
      },
    });
    expect(response.status).toBe(503);
    expect((await json(response)).error.code).toBe("SERVICE_UNAVAILABLE");
    expect(
      await getPool()
        .query("SELECT id FROM media_assets")
        .then((result) => result.rowCount),
    ).toBe(0);
    const { GET } = await import("@/app/api/health/route");
    expect((await api(GET, "GET", "/api/health")).status).toBe(200);
    expect(
      (
        await api(mediaRoute.GET, "GET", "/api/v1/media/unknown", {
          params: { mediaId: crypto.randomUUID() },
        })
      ).status,
    ).toBe(404);
  });
});
