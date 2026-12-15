import { z } from "zod";

import { singleLine, singleLineOrNull } from "@/shared/validation/text";

const regionNames = new Intl.DisplayNames(["en"], {
  type: "region",
  fallback: "none",
});
/** Codes ICU knows but that are not countries a business can be in. */
const NOT_COUNTRIES = new Set(["EU", "UN", "ZZ"]);

/** ISO 3166-1 alpha-2, upper-cased. Matches the `country_code_format` check. */
export const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, { error: "Use a two-letter country code", abort: true })
  .refine(
    (v) => !NOT_COUNTRIES.has(v) && regionNames.of(v) !== undefined,
    "Unknown country code",
  );

export const locationIdParamSchema = z.strictObject({ locationId: z.uuid() });
export const worldIdParamSchema = z.strictObject({ worldId: z.uuid() });

const fields = {
  label: singleLine(80),
  addressLine1: singleLineOrNull(120),
  addressLine2: singleLineOrNull(120),
  city: singleLine(100),
  region: singleLineOrNull(100),
  postalCode: singleLineOrNull(20),
  countryCode: countryCodeSchema,
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  isAddressPublic: z.boolean(),
};

const coordinatesPaired = (v: {
  latitude?: number | null;
  longitude?: number | null;
}) =>
  (v.latitude === undefined) === (v.longitude === undefined) &&
  (v.latitude === null) === (v.longitude === null);

const PAIRED = "Provide latitude and longitude together (or both null)";

/**
 * POST /professionals/me/locations. Ownership, `isActive` and ids are never
 * accepted. `isPrimary: true` makes it the primary location; the first one is
 * primary automatically.
 */
export const createLocationSchema = z
  .strictObject({
    ...fields,
    addressLine1: fields.addressLine1.optional(),
    addressLine2: fields.addressLine2.optional(),
    region: fields.region.optional(),
    postalCode: fields.postalCode.optional(),
    latitude: fields.latitude.optional(),
    longitude: fields.longitude.optional(),
    isAddressPublic: fields.isAddressPublic.optional(),
    isPrimary: z.boolean().optional(),
  })
  .refine(coordinatesPaired, { message: PAIRED, path: ["latitude"] });

/**
 * PATCH. `isPrimary` can only be set to true (pick another location to move the
 * primary); `isActive: false` is the safe alternative to deleting.
 */
export const updateLocationSchema = z
  .strictObject({
    ...fields,
    isPrimary: z.literal(true),
    isActive: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field")
  .refine(coordinatesPaired, { message: PAIRED, path: ["latitude"] });

export type CreateLocationInput = z.output<typeof createLocationSchema>;
export type UpdateLocationInput = z.output<typeof updateLocationSchema>;

/** POST /professionals/me/worlds */
export const joinWorldSchema = z.strictObject({
  world: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9-]{1,30}$/, "Invalid world"),
});
