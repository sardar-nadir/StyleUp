"use client";

import { useAccount } from "@/components/auth/auth-controls";
import { ProfessionalProfile } from "@/components/booking/professional-profile";

/** The owner's own public page, even while hidden. Nobody else can load it. */
export function StudioPreview() {
  const { account } = useAccount();
  return <ProfessionalProfile identifier={account?.glowId ?? ""} preview />;
}
