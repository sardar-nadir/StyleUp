import { describe, expect, it } from "vitest";
import { z } from "zod";

import { errorResponse, toAppError } from "@/server/http/responses";
import { RateLimitError, ValidationError } from "@/shared/errors";
import { parseInput } from "@/shared/validation";

describe("error handling", () => {
  it("hides the details of unknown errors", async () => {
    const error = toAppError(new Error("password=hunter2 at db-host:5432"));
    const response = errorResponse(error, "req-12345678");

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong",
        requestId: "req-12345678",
      },
    });
  });

  it("turns invalid input into a 422 with field paths", () => {
    const schema = z.strictObject({ name: z.string() });

    expect(() => parseInput(schema, { name: 1, role: "ADMIN" })).toThrow(
      ValidationError,
    );
    try {
      parseInput(schema, { name: 1 });
    } catch (error) {
      expect((error as ValidationError).status).toBe(422);
      expect((error as ValidationError).details?.[0]?.path).toBe("name");
    }
  });

  it("treats a raw ZodError as an internal error", () => {
    const result = z.string().safeParse(1);
    expect(toAppError(result.error).status).toBe(500);
  });

  it("sets Retry-After on rate limit responses", () => {
    const response = errorResponse(new RateLimitError(30), "req-12345678");
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("30");
  });
});
