import type { Role } from "@/modules/auth/roles";

/** The signed-in user's own account. Internal database ids are not exposed. */
export interface UserMeDto {
  name: string;
  email: string;
  emailVerified: boolean;
  emailVerificationRequired: boolean;
  role: Role;
  status: "active";
  createdAt: string;
  /** Null until onboarding is complete (and always null for ADMIN). */
  glowId: string | null;
  shareUrl: string | null;
  onboarding: {
    /** True for a social sign-in that has not chosen CLIENT or PROFESSIONAL yet. */
    accountTypeRequired: boolean;
  };
}
