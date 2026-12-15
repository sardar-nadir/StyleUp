import "server-only";

import type { z } from "zod";

import {
  BadRequestError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
} from "@/shared/errors";
import { parseInput } from "@/shared/validation";

const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;
const DEFAULT_MAX_BODY_BYTES = 100 * 1024;

/** Reuses a well-formed upstream ID; anything else is replaced. */
export function getRequestId(headers: Headers): string {
  const incoming = headers.get("x-request-id");
  return incoming && REQUEST_ID_PATTERN.test(incoming)
    ? incoming
    : crypto.randomUUID();
}

async function readLimited(request: Request, maxBytes: number) {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) {
    throw new PayloadTooLargeError();
  }

  // Count while streaming, since Content-Length can be absent or wrong.
  const decoder = new TextDecoder();
  let received = 0;
  let text = "";
  if (request.body) {
    for await (const chunk of request.body) {
      received += chunk.byteLength;
      if (received > maxBytes) throw new PayloadTooLargeError();
      text += decoder.decode(chunk, { stream: true });
    }
  }
  return { text: text + decoder.decode(), received };
}

function requireJsonContentType(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    throw new UnsupportedMediaTypeError("Expected application/json");
  }
}

function parseJson<T extends z.ZodType>(text: string, schema: T): z.output<T> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (cause) {
    throw new BadRequestError("Malformed JSON body", { cause });
  }

  return parseInput(schema, json);
}

export async function readJsonBody<T extends z.ZodType>(
  request: Request,
  schema: T,
  { maxBytes = DEFAULT_MAX_BODY_BYTES } = {},
): Promise<z.output<T>> {
  requireJsonContentType(request);
  const { text } = await readLimited(request, maxBytes);
  return parseJson(text, schema);
}

export async function readOptionalJsonBody<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<z.output<T> | undefined> {
  // Next's proxy can pass an empty stream for a bodyless POST.
  const { text, received } = await readLimited(request, DEFAULT_MAX_BODY_BYTES);
  if (received === 0) return undefined;
  requireJsonContentType(request);
  return parseJson(text, schema);
}

export function readSearchParams<T extends z.ZodType>(
  request: Request,
  schema: T,
): z.output<T> {
  const params = new URL(request.url).searchParams;
  const entries = [...new Set(params.keys())].map((key) => {
    const values = params.getAll(key);
    return [key, values.length > 1 ? values : values[0]] as const;
  });
  return parseInput(schema, Object.fromEntries(entries));
}
