import "server-only";

import { Readable } from "node:stream";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { getStorageEnv } from "@/config/env/server";
import { r2Origin } from "@/config/r2-endpoint";
import { ServiceUnavailableError } from "@/shared/errors";

let client: S3Client | undefined;

export function getR2Client(): S3Client {
  if (client) return client;
  const env = getStorageEnv();

  return (client = new S3Client({
    region: "auto",
    endpoint: r2Origin(env.R2_ACCOUNT_ID, env.R2_JURISDICTION),
    // Keeps upload URLs on the single host that the CSP allows.
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
    // R2 rejects the SDK's default CRC checksums on presigned uploads.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    maxAttempts: 1,
  }));
}

/**
 * Short-lived URL for a direct browser upload. Content type and length are
 * signed, so R2 rejects a body that differs from what was validated. Callers
 * must authorize the user and validate the request first (modules/media).
 */
export function createPresignedUploadUrl({
  key,
  contentType,
  sizeBytes,
  expiresInSeconds = 300,
  signingDate,
}: {
  key: string;
  contentType: string;
  sizeBytes: number;
  expiresInSeconds?: number;
  signingDate?: Date;
}): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: getStorageEnv().R2_BUCKET_NAME,
    Key: key,
    ContentType: contentType,
    ContentLength: sizeBytes,
    IfNoneMatch: "*",
  });

  return getSignedUrl(getR2Client(), command, {
    expiresIn: expiresInSeconds,
    signingDate,
    signableHeaders: new Set([
      "content-type",
      "content-length",
      "if-none-match",
    ]),
  });
}

export type StagingRead =
  | { kind: "found"; contentType: string | undefined; bytes: Buffer }
  | { kind: "missing" | "invalid" };

/** Explicit test seam. Production always uses the configured R2 adapter. */
export interface MediaStorage {
  signUpload: typeof createPresignedUploadUrl;
  signDownload(
    key: string,
    signingDate: Date,
    expiresIn: number,
  ): Promise<string>;
  readStaging(key: string, expectedSize: number): Promise<StagingRead>;
  putVerified(key: string, contentType: string, bytes: Buffer): Promise<void>;
  delete(key: string): Promise<void>;
}

async function safely<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch {
    // R2 errors can identify object keys or include signed request details.
    throw new ServiceUnavailableError();
  }
}

export function getMediaStorage(): MediaStorage {
  let bucket: string;
  let r2: S3Client;
  try {
    bucket = getStorageEnv().R2_BUCKET_NAME;
    r2 = getR2Client();
  } catch {
    throw new ServiceUnavailableError();
  }
  const timeout = () => AbortSignal.timeout(8_000);
  return {
    signUpload: (options) => safely(() => createPresignedUploadUrl(options)),
    signDownload: (key, signingDate, expiresIn) =>
      safely(() =>
        getSignedUrl(r2, new GetObjectCommand({ Bucket: bucket, Key: key }), {
          signingDate,
          expiresIn,
        }),
      ),
    readStaging: (key, expectedSize) =>
      safely(async () => {
        const abortSignal = timeout();
        try {
          const object = await r2.send(
            new GetObjectCommand({ Bucket: bucket, Key: key }),
            { abortSignal },
          );
          const stream = object.Body;
          if (!(stream instanceof Readable))
            throw new ServiceUnavailableError();
          const chunks: Buffer[] = [];
          let received = 0;
          const abort = () =>
            stream.destroy(new Error("Storage read timed out"));
          abortSignal.addEventListener("abort", abort, { once: true });
          try {
            abortSignal.throwIfAborted();
            if (object.ContentLength !== expectedSize)
              return { kind: "invalid" };
            for await (const chunk of stream as AsyncIterable<Buffer>) {
              received += chunk.length;
              if (received > expectedSize) return { kind: "invalid" };
              chunks.push(chunk);
            }
            return received === expectedSize
              ? {
                  kind: "found",
                  contentType: object.ContentType,
                  bytes: Buffer.concat(chunks, received),
                }
              : { kind: "invalid" };
          } finally {
            abortSignal.removeEventListener("abort", abort);
            stream.destroy();
          }
        } catch (error) {
          if (
            error instanceof Error &&
            ["NoSuchKey", "NotFound"].includes(error.name)
          )
            return { kind: "missing" };
          throw error;
        }
      }),
    putVerified: (key, contentType, bytes) =>
      safely(async () => {
        await r2.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: bytes,
            ContentLength: bytes.length,
            ContentType: contentType,
            CacheControl: "private, no-store",
            ContentDisposition: "inline",
          }),
          { abortSignal: timeout() },
        );
      }),
    delete: (key) =>
      safely(async () => {
        await r2.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), {
          abortSignal: timeout(),
        });
      }),
  };
}
