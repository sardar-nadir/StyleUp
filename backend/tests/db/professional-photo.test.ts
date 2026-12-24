import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import * as lookRoute from "@/app/api/v1/looks/[lookId]/route";
import * as looksRoute from "@/app/api/v1/looks/route";
import * as profileRoute from "@/app/api/v1/professionals/[identifier]/route";
import * as ownProfileRoute from "@/app/api/v1/professionals/me/route";
import * as worldsRoute from "@/app/api/v1/professionals/me/worlds/route";
import { mediaEnvSchema } from "@/config/env/schemas";
import { seedBeautyWorlds } from "@/infrastructure/db/seeds/beauty-worlds";
import type { AuthUser } from "@/modules/auth/authorization";
import { createMediaService } from "@/modules/media/media.service";

import { api, json, markVerified, register } from "./app";
import { closePool, dbEnabled, getPool, getTestDb, resetData } from "./helpers";
import { TestStorage } from "./media-storage";

const me = "/api/v1/professionals/me";
let png: Buffer;

const patchMe = (cookie: string, body: object) =>
  api(ownProfileRoute.PATCH, "PATCH", me, { cookie, body });
const getMe = (cookie: string) =>
  api(ownProfileRoute.GET, "GET", me, { cookie });
const publicProfile = (identifier: string) =>
  api(profileRoute.GET, "GET", "/api/v1/professionals/" + identifier, {
    params: { identifier },
  });

async function account(role: "PROFESSIONAL" | "CLIENT") {
  const created = await register(role);
  expect(created.status).toBe(200);
  await markVerified(created.email);
  const {
    rows: [row],
  } = await getPool().query<{ id: string; glowId: string }>(
    'SELECT u.id, g.glow_id AS "glowId" FROM users u JOIN glow_ids g ON g.user_id=u.id WHERE u.email=$1',
    [created.email],
  );
  if (!row) throw new Error("Account missing");
  return { ...created, ...row, role, emailVerified: true };
}

function harness() {
  const storage = new TestStorage();
  const media = createMediaService({
    storage: () => storage,
    database: getTestDb,
    getLimits: () => mediaEnvSchema.parse({}),
  });
  return {
    media,
    async upload(
      user: AuthUser,
      purpose: "portfolio" | "profile_photo" | "appointment_reference",
      visibility: "public" | "private",
    ) {
      const { asset, upload } = await media.authorizeUpload(
        user,
        {
          contentType: "image/png",
          sizeBytes: png.length,
          purpose,
          visibility,
        },
        "pro-photo-test",
      );
      storage.objects.set(new URL(upload.url).pathname.slice(1), {
        contentType: "image/png",
        bytes: png,
      });
      await media.completeUpload(user, asset.id, "pro-photo-test");
      return asset.id;
    },
  };
}

const status = async (id: string) =>
  (
    await getPool().query<{ status: string }>(
      "SELECT status FROM media_assets WHERE id=$1",
      [id],
    )
  ).rows[0]?.status;

describe.skipIf(!dbEnabled)("Professional profile photo", () => {
  beforeAll(async () => {
    png = await sharp({
      create: { width: 40, height: 40, channels: 3, background: "#7a4f3a" },
    })
      .png()
      .toBuffer();
  });
  beforeEach(async () => {
    await resetData();
    await seedBeautyWorlds(getTestDb());
  });
  afterAll(closePool);

  it("sets, shows publicly, replaces and removes a public portfolio photo", async () => {
    const pro = await account("PROFESSIONAL");
    const { upload } = harness();
    const first = await upload(pro, "portfolio", "public");

    const set = await patchMe(pro.cookie, {
      avatarMediaId: first,
      bio: "Colour and cutting",
      isPublic: true,
    });
    expect(set.status).toBe(200);
    const { data: owner } = await json(set);
    expect(owner.avatar).toEqual({
      mediaId: first,
      accessUrl: `/api/v1/media/${first}`,
    });
    expect(owner.slugUrl).toMatch(/\/p\//);

    const shown = await json(await publicProfile(pro.glowId));
    expect(shown.data.avatar).toEqual({ accessUrl: `/api/v1/media/${first}` });
    expect(shown.data).not.toHaveProperty("avatarMediaId");

    // Replacing retires the unused old photo so its storage is released.
    const second = await upload(pro, "portfolio", "public");
    expect((await patchMe(pro.cookie, { avatarMediaId: second })).status).toBe(
      200,
    );
    expect(await status(first)).toBe("deleted");
    expect((await json(await getMe(pro.cookie))).data.avatar.mediaId).toBe(
      second,
    );

    const removed = await patchMe(pro.cookie, { avatarMediaId: null });
    expect((await json(removed)).data.avatar).toBeNull();
    expect(await status(second)).toBe("deleted");
    expect(
      (await json(await publicProfile(pro.glowId))).data.avatar,
    ).toBeNull();
  });

  it("keeps a replaced photo that a Look still shows", async () => {
    const pro = await account("PROFESSIONAL");
    const { upload } = harness();
    expect(
      (
        await api(worldsRoute.POST, "POST", me + "/worlds", {
          cookie: pro.cookie,
          body: { world: "hair" },
        })
      ).status,
    ).toBe(201);
    const image = await upload(pro, "portfolio", "public");
    const look = await api(looksRoute.POST, "POST", "/api/v1/looks", {
      cookie: pro.cookie,
      body: { title: "Copper swing", world: "hair", mediaIds: [image] },
    });
    expect(look.status).toBe(201);
    expect((await patchMe(pro.cookie, { avatarMediaId: image })).status).toBe(
      200,
    );
    expect((await patchMe(pro.cookie, { avatarMediaId: null })).status).toBe(
      200,
    );
    expect(await status(image)).toBe("verified");
    const lookId = (await json(look)).data.id;
    const read = await api(lookRoute.GET, "GET", "/api/v1/looks/" + lookId, {
      cookie: pro.cookie,
      params: { lookId },
    });
    expect((await json(read)).data.mediaIds).toEqual([image]);
  });

  it("refuses private, unverified and other people's images", async () => {
    const pro = await account("PROFESSIONAL");
    const other = await account("PROFESSIONAL");
    const client = await account("CLIENT");
    const { upload, media } = harness();

    const privateImage = await upload(pro, "portfolio", "private");
    const othersImage = await upload(other, "portfolio", "public");
    const clientPhoto = await upload(client, "profile_photo", "private");
    const { asset: pending } = await media.authorizeUpload(
      pro,
      {
        contentType: "image/png",
        sizeBytes: png.length,
        purpose: "portfolio",
        visibility: "public",
      },
      "pro-photo-test",
    );

    for (const id of [privateImage, othersImage, clientPhoto, pending.id]) {
      const refused = await patchMe(pro.cookie, { avatarMediaId: id });
      expect(refused.status).toBe(422);
      expect((await json(refused)).error.details[0].path).toBe("avatarMediaId");
    }
    expect((await json(await getMe(pro.cookie))).data.avatar).toBeNull();
    expect(await status(othersImage)).toBe("verified");
  });

  it("hides a photo that is later deleted", async () => {
    const pro = await account("PROFESSIONAL");
    const { upload, media } = harness();
    const image = await upload(pro, "portfolio", "public");
    await patchMe(pro.cookie, {
      avatarMediaId: image,
      bio: "Barber",
      isPublic: true,
    });
    await media.deleteMedia(pro, image, "pro-photo-test");
    expect((await json(await getMe(pro.cookie))).data.avatar).toBeNull();
    expect(
      (await json(await publicProfile(pro.glowId))).data.avatar,
    ).toBeNull();
  });
});
