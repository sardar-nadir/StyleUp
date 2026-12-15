import { DrizzleQueryError } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { createLogger } from "@/infrastructure/logging/logger";
import { serializeError } from "@/infrastructure/logging/serialize-error";

function capture() {
  const lines: string[] = [];
  const logger = createLogger("info", {
    write: (line: string) => void lines.push(line),
  });
  return { logger, output: () => lines.join("") };
}

describe("logging", () => {
  it("redacts sensitive keys", () => {
    const { logger, output } = capture();
    logger.info({
      password: "s3cret-1",
      user: { email: "person@example.com" },
      req: { headers: { cookie: "s3cret-2", "set-cookie": "s3cret-3" } },
    });

    expect(output()).not.toMatch(/s3cret|person@example\.com/);
    expect(output()).toContain("[REDACTED]");
  });

  it("drops query parameters and row values from database errors", () => {
    const driverError = Object.assign(new Error("duplicate key value"), {
      code: "23505",
      detail: "Key (email)=(person@example.com) already exists.",
    });
    const error = new DrizzleQueryError(
      "insert into users values ($1)",
      ["person@example.com"],
      driverError,
    );

    const serialized = serializeError(error);

    expect(JSON.stringify(serialized)).not.toContain("person@example.com");
    expect(serialized.message).toBe("Database query failed");
    expect(serialized.cause).toMatchObject({ code: "23505" });
  });

  const queryError = new DrizzleQueryError("select $1", ["s3cret-param"]);

  it.each([
    ["an err property", { err: queryError }],
    ["an error property", { error: queryError }],
    ["a bare error", queryError],
  ])("does not leak %s logged without a message", (_label, payload) => {
    const { logger, output } = capture();
    logger.error(payload);

    expect(output()).toContain("Database query failed");
    expect(output()).not.toContain("s3cret-param");
  });
});
