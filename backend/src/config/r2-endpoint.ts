import { z } from "zod";

export const r2JurisdictionSchema = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.enum(["default", "us", "eu", "fedramp"]).default("default"),
);

export function r2Origin(
  accountId: string,
  jurisdiction: z.output<typeof r2JurisdictionSchema>,
): string {
  const label = jurisdiction === "default" ? "" : `.${jurisdiction}`;
  return `https://${accountId}${label}.r2.cloudflarestorage.com`;
}
