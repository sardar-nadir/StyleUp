import { z } from "zod";

import { countryCodeSchema } from "@/modules/professionals/locations.schemas";
import { paginationQuerySchema } from "@/server/http/pagination";
import { singleLine } from "@/shared/validation/text";

const decimal = z
  .string()
  .regex(/^-?\d{1,3}(?:\.\d{1,10})?$/)
  .transform(Number);
const minorUnits = z
  .string()
  .regex(/^\d{1,9}$/)
  .transform(Number)
  .pipe(z.number().int().min(0).max(100_000_000));
const searchText = (max: number) => singleLine(max).pipe(z.string().min(3));
export const discoveryQuerySchema = paginationQuerySchema
  .extend({
    q: searchText(100).optional(),
    world: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z][a-z0-9-]{1,30}$/)
      .optional(),
    service: searchText(120).optional(),
    serviceId: z.uuid().optional(),
    city: singleLine(100).optional(),
    region: singleLine(100).optional(),
    postalCode: singleLine(20).optional(),
    countryCode: countryCodeSchema.optional(),
    latitude: decimal.pipe(z.number().min(-90).max(90)).optional(),
    longitude: decimal.pipe(z.number().min(-180).max(180)).optional(),
    radiusKm: decimal.pipe(z.number().min(1).max(100)).optional(),
    minPriceMinor: minorUnits.optional(),
    maxPriceMinor: minorUnits.optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    bookingReady: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
    sort: z.enum(["relevance", "distance", "price", "-price"]).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const nearby =
      value.latitude !== undefined && value.longitude !== undefined;
    if ((value.latitude === undefined) !== (value.longitude === undefined)) {
      ctx.addIssue({
        code: "custom",
        path: ["latitude"],
        message: "Provide both coordinates",
      });
    }
    if (
      !nearby &&
      (value.radiusKm !== undefined || value.sort === "distance")
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["latitude"],
        message: "Provide a center for nearby search",
      });
    }
    if (
      !value.currency &&
      (value.minPriceMinor !== undefined ||
        value.maxPriceMinor !== undefined ||
        value.sort === "price" ||
        value.sort === "-price")
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["currency"],
        message: "Supply one currency to compare prices",
      });
    }
    if (
      value.minPriceMinor !== undefined &&
      value.maxPriceMinor !== undefined &&
      value.minPriceMinor > value.maxPriceMinor
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxPriceMinor"],
        message: "Maximum price must be at least the minimum",
      });
    }
  })
  .transform(({ latitude, longitude, radiusKm, sort, ...query }) => {
    const nearby =
      latitude === undefined || longitude === undefined
        ? undefined
        : { latitude, longitude, radiusKm: radiusKm ?? 25 };
    return {
      ...query,
      nearby,
      sort: sort ?? (nearby ? "distance" : "relevance"),
    };
  });

export type DiscoveryQuery = z.output<typeof discoveryQuerySchema>;
export type Nearby = NonNullable<DiscoveryQuery["nearby"]>;
