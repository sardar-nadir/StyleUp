"use client";

import { ClientOnboarding } from "@/components/onboarding/client-onboarding";
import { StudioHome } from "@/components/studio/studio-home";

import { AccountHome, Onboarding, ProtectedAccount } from "./glowid-onboarding";

export function AccountPage() {
  return (
    <ProtectedAccount area="account">
      {(account) =>
        account.role === "PROFESSIONAL" ? (
          <StudioHome account={account} />
        ) : (
          <AccountHome account={account} />
        )
      }
    </ProtectedAccount>
  );
}

export function OnboardingPage() {
  return (
    <ProtectedAccount area="onboarding">
      {(account) =>
        account.role === "ADMIN" ? (
          <AccountHome account={account} />
        ) : account.role === "CLIENT" ? (
          <ClientOnboarding account={account} />
        ) : (
          <Onboarding account={account} />
        )
      }
    </ProtectedAccount>
  );
}
