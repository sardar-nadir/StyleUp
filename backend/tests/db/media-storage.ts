import type { MediaStorage } from "@/infrastructure/storage/r2";

export class TestStorage implements MediaStorage {
  readonly objects = new Map<string, { contentType: string; bytes: Buffer }>();
  readonly uploads: string[] = [];
  readonly downloads: string[] = [];
  readonly verifiedWrites: string[] = [];
  failDelete = false;
  failPut = false;

  async signUpload({ key }: Parameters<MediaStorage["signUpload"]>[0]) {
    this.uploads.push(key);
    return "https://storage.invalid/" + key;
  }

  async signDownload(key: string) {
    this.downloads.push(key);
    return "https://storage.invalid/" + key;
  }

  async readStaging(key: string) {
    const object = this.objects.get(key);
    return object
      ? { kind: "found" as const, ...object }
      : { kind: "missing" as const };
  }

  async putVerified(key: string, contentType: string, bytes: Buffer) {
    if (this.failPut) throw new Error("test put failed");
    this.verifiedWrites.push(key);
    this.objects.set(key, { contentType, bytes });
  }

  async delete(key: string) {
    if (this.failDelete) throw new Error("test deletion failed");
    this.objects.delete(key);
  }
}
