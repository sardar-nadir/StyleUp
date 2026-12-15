import "server-only";

import { getPublicClientProfile } from "@/modules/clients/clients.service";
import { getPublicProfessionalProfile } from "@/modules/professionals/professionals.service";
import { NotFoundError } from "@/shared/errors";

import { resolveActiveGlowId } from "./glow-id.service";

/**
 * Public profile behind a GlowID. Lives apart from glow-id.service so the
 * identity core (generation, lookup) does not depend on the profile modules,
 * which depend on it.
 */
export async function getPublicProfileByGlowId(glowId: string) {
  const owner = await resolveActiveGlowId(glowId);
  if (owner.role === "CLIENT") {
    return getPublicClientProfile(owner.userId, owner.glowId);
  }
  if (owner.role === "PROFESSIONAL") {
    return getPublicProfessionalProfile(owner.glowId);
  }
  throw new NotFoundError(); // ADMIN has no public profile
}
