import { z } from "zod";

import { AVAILABILITY_EXCEPTION_TYPES } from "@/infrastructure/db/schema/enums";
import { singleLineOrNull } from "@/shared/validation/text";

const clock = "(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9])?";
const normalize = (value: string) =>
  value.length === 5 ? value + ":00" : value;
const startTime = z
  .string()
  .regex(new RegExp("^" + clock + "$"))
  .transform(normalize);
const endTime = z
  .string()
  .regex(new RegExp("^(?:" + clock + "|24:00(?::00)?)$"))
  .transform(normalize);

export const workingIntervalSchema = z
  .strictObject({
    locationId: z.uuid().nullable().default(null),
    dayOfWeek: z.number().int().min(1).max(7),
    startTime,
    endTime,
  })
  .refine((value) => value.startTime < value.endTime, {
    path: ["endTime"],
    message: "End must be after start on the same day",
  });

export const replaceWorkingHoursSchema = z.strictObject({
  intervals: z.array(workingIntervalSchema).max(256),
});

const instant = z.iso
  .datetime({ offset: true })
  .refine((value) => !value.includes("."), "Use whole seconds");
const exceptionFields = {
  locationId: z.uuid().nullable().optional(),
  date: z.iso.date(),
  type: z.enum(AVAILABILITY_EXCEPTION_TYPES),
  startAt: instant.nullable().optional(),
  endAt: instant.nullable().optional(),
  reason: singleLineOrNull(200).optional(),
};

const paired = (value: { startAt?: string | null; endAt?: string | null }) =>
  (value.startAt === undefined) === (value.endAt === undefined) &&
  (value.startAt === null) === (value.endAt === null);
const pairing = {
  path: ["startAt"],
  message: "Provide both timestamps or clear both with null",
};

export const createExceptionSchema = z
  .strictObject(exceptionFields)
  .refine(paired, pairing);
export const updateExceptionSchema = z
  .strictObject(exceptionFields)
  .partial()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one field",
  )
  .refine(paired, pairing);
export const exceptionIdParamSchema = z.strictObject({ exceptionId: z.uuid() });

export type WorkingInterval = z.output<typeof workingIntervalSchema>;
export type CreateExceptionInput = z.output<typeof createExceptionSchema>;
export type UpdateExceptionInput = z.output<typeof updateExceptionSchema>;
