import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  getRequestId,
  readJsonBody,
  readOptionalJsonBody,
  readSearchParams,
} from "@/server/http/request";
import {
  BadRequestError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
  ValidationError,
} from "@/shared/errors";

const schema = z.strictObject({ name: z.string() });

const post = (body: string, contentType = "application/json") =>
  new Request("http://localhost/api/x", {
    method: "POST",
    headers: { "content-type": contentType },
    body,
  });

describe("request parsing", () => {
  it("parses and validates a JSON body", async () => {
    await expect(readJsonBody(post('{"name":"a"}'), schema)).resolves.toEqual({
      name: "a",
    });
  });

  it.each([
    ["wrong content type", post("{}", "text/plain"), UnsupportedMediaTypeError],
    ["malformed JSON", post("{"), BadRequestError],
    ["unknown keys", post('{"name":"a","role":"ADMIN"}'), ValidationError],
  ])("rejects %s", async (_label, request, errorClass) => {
    await expect(readJsonBody(request, schema)).rejects.toThrow(errorClass);
  });

  it("enforces the size limit while streaming", async () => {
    await expect(
      readJsonBody(post('{"name":"aaaaaaaaaa"}'), schema, { maxBytes: 8 }),
    ).rejects.toThrow(PayloadTooLargeError);
  });

  it("treats an empty request stream as an omitted optional body", async () => {
    const request = post("", "text/plain");
    expect(request.body).not.toBeNull();
    await expect(
      readOptionalJsonBody(request, schema),
    ).resolves.toBeUndefined();
  });

  it("still validates content type and shape for nonempty optional bodies", async () => {
    await expect(
      readOptionalJsonBody(post("{}", "text/plain"), schema),
    ).rejects.toThrow(UnsupportedMediaTypeError);
    await expect(
      readOptionalJsonBody(post('{"role":"ADMIN"}'), schema),
    ).rejects.toThrow(ValidationError);
    await expect(
      readOptionalJsonBody(post('{"name":"a"}'), schema),
    ).resolves.toEqual({ name: "a" });
  });

  it("keeps repeated search parameters as an array", () => {
    const request = new Request("http://localhost/?tag=a&tag=b&q=x");

    expect(
      readSearchParams(
        request,
        z.object({ tag: z.array(z.string()), q: z.string() }),
      ),
    ).toEqual({ tag: ["a", "b"], q: "x" });
  });

  it("replaces malformed request IDs", () => {
    const id = (value: string) =>
      getRequestId(new Headers({ "x-request-id": value }));

    expect(id("upstream-id-123")).toBe("upstream-id-123");
    expect(id("bad id <script>")).toMatch(/^[0-9a-f-]{36}$/);
  });
});
