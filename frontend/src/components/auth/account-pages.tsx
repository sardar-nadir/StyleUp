"use client";

import { AccountHome, Onboarding, ProtectedAccount } from "./glowid-onboarding";

export function AccountPage() {
  return (
    <ProtectedAccount area="account">
      {(account) => <AccountHome account={account} />}
    </ProtectedAccount>
  );
}

export function OnboardingPage() {
  return (
    <ProtectedAccount area="onboarding">
      {(account) =>
        account.role === "ADMIN" ? (
          <AccountHome account={account} />
        ) : (
          <Onboarding account={account} />
        )
      }
    </ProtectedAccount>
  );
}
