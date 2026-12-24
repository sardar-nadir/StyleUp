"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { ClientOnboarding } from "@/components/onboarding/client-onboarding";

import { AuthShell } from "./auth-shell";
import { AccountHome, Onboarding, ProtectedAccount } from "./glowid-onboarding";

/** `/glowid`: sends people to their own GlowID page. Admins have no GlowID. */
export function AccountPage() {
  return (
    <ProtectedAccount area="account">
      {(account) =>
        account.role === "ADMIN" ? (
          <AccountHome account={account} />
        ) : (
          <OwnPage glowId={account.glowId} />
        )
      }
    </ProtectedAccount>
  );
}

function OwnPage({ glowId }: { glowId: string | null }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(
      glowId ? `/glowid/${encodeURIComponent(glowId)}` : "/onboarding",
    );
  }, [glowId, router]);
  return (
    <AuthShell title="Your GlowID">
      <p role="status">Opening your GlowID…</p>
    </AuthShell>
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
