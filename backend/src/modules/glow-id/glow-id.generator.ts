import { randomInt } from "node:crypto";

/**
 * Lowercase letters and digits without look-alikes (no 0/o, 1/l/i). 31 symbols
 * x 10 positions is about 8e14 values; at that size random collisions are
 * negligible, and the database unique index still settles any that occur.
 *
 * Only [a-z0-9] is used so a GlowID also satisfies the professional slug format.
 */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const GLOW_ID_LENGTH = 10;

export { GLOW_ID_PATTERN } from "./glow-id.policy";

export function generateGlowId(): string {
  let id = "";
  // randomInt is uniform (no modulo bias) and uses the OS CSPRNG.
  for (let i = 0; i < GLOW_ID_LENGTH; i += 1) {
    id += ALPHABET[randomInt(ALPHABET.length)];
  }
  return id;
}
